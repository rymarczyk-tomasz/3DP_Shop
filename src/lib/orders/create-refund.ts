import { PaymentStatus, ReturnStatus } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { warsawDayKey, warsawDayStart } from "@/lib/warsaw-day";
import { db } from "@/lib/db";
import type { NotificationTarget } from "@/lib/notifications/orders";
import { calculateRefund, RefundSelectionError } from "@/lib/orders/refund-amount";
import {
  isNothingLeftToShip,
  isTransfer,
  refundOrderSelect,
  refundState,
} from "@/lib/orders/refund-state";
import { completeRefund, deliverAll, lockOrderAndPayments } from "@/lib/orders/settle-refund";
import { submitRefund } from "@/lib/orders/submit-refund";
import { getPaymentProviderById } from "@/lib/payments/registry";
import { blocksManualShipment } from "@/lib/shipping/shipping-lease";
import { readReturnedItems, type ReturnedItem } from "@/lib/returns/eligibility";
import { hasActiveRefund, isRefundOnHold } from "@/lib/returns/refund-hold";
import type {
  RefundableItem,
  RefundCalculation,
  RefundLine,
  RefundSelection,
} from "@/lib/types/refund";

export type RefundErrorReason =
  | "not_found"
  | "status_changed"
  // Something was refunded since the page was opened.
  | "refund_changed"
  | "refund_invalid"
  | "refund_exceeds_payment"
  // Some piece of the return request is missing from the refund.
  | "refund_not_covering"
  | "refund_while_shipping"
  | "refund_unavailable"
  | "transfer_date_invalid";

export class RefundError extends Error {
  constructor(readonly reason: RefundErrorReason) {
    super(`Refund refused: ${reason}`);
    this.name = "RefundError";
  }
}

export type CreateRefundInput = {
  orderId: string;
  what:
    | {
        kind: "order";
        selections: readonly RefundSelection[];
        includeShipping: boolean;
        returnRequestId?: string;
      }
    // A second payment for the same order, sent back whole.
    | { kind: "overpayment"; paymentId: string };
  // RefundState.refundCount the admin saw when choosing.
  seenRefundCount: number;
  // Only for a payment by bank transfer, which the admin sends back by hand first.
  transfer?: { day: string; reference: string | null };
};

export type CreateRefundResult = {
  refundId: string;
  outcome: "succeeded" | "pending" | "failed" | "not_sent";
};

// The day the admin typed as a moment for the reports: now for today, noon for an earlier day.
export function transferMoment(day: string, notBefore: Date, now: Date): Date {
  const today = warsawDayKey(now);
  if (day === today) return now;
  if (day > today || day < warsawDayKey(notBefore)) throw new RefundError("transfer_date_invalid");
  let start: Date;
  try {
    start = warsawDayStart(day);
  } catch {
    throw new RefundError("transfer_date_invalid");
  }
  return new Date(start.getTime() + 12 * 60 * 60 * 1000);
}

// Saves the refund with its amount, counted from the order's own items, and only then calls the
// operator. Refunds of one order wait for each other on the order and payment rows, so together
// they never exceed the payment.
export async function createRefund(
  { orderId, what, seenRefundCount, transfer }: CreateRefundInput,
  { actorLabel, audit, now = new Date() }: { actorLabel: string; audit: AuditActor; now?: Date },
): Promise<CreateRefundResult> {
  const created = await db.$transaction(
    async (tx): Promise<{ id: string; done: boolean; emails: NotificationTarget[] }> => {
      if (!(await lockOrderAndPayments(tx, orderId))) throw new RefundError("not_found");
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: {
          ...refundOrderSelect,
          createdAt: true,
          anonymizedAt: true,
          shippingLeaseUntil: true,
          shippingUncertainAt: true,
          shipment: { select: { id: true } },
        },
      });
      const state = refundState(order);
      if (state.refundCount !== seenRefundCount) throw new RefundError("refund_changed");

      const overpayment = what.kind === "overpayment";
      const payment = overpayment
        ? state.overpayments.find(({ id }) => id === what.paymentId)
        : state.payment;
      if (!payment) throw new RefundError("status_changed");

      let calculation: RefundCalculation;
      if (overpayment) {
        calculation = { lines: [], shippingGross: 0, amountGross: payment.leftGross };
      } else {
        try {
          calculation = calculateRefund({
            items: state.items,
            selections: what.selections,
            shipping: { ...state.shipping, include: what.includeShipping },
          });
        } catch (error) {
          if (error instanceof RefundSelectionError) throw new RefundError("refund_invalid");
          throw error;
        }
      }
      if (calculation.amountGross > payment.leftGross) {
        throw new RefundError("refund_exceeds_payment");
      }

      // The broker may be selling the parcel at this very moment.
      const wouldEmpty = isNothingLeftToShip(order.items, [
        ...order.refunds,
        { items: calculation.lines, status: PaymentStatus.PENDING },
      ]);
      if (!overpayment && wouldEmpty && !order.shipment && blocksManualShipment(order)) {
        throw new RefundError("refund_while_shipping");
      }

      const byTransfer = isTransfer(payment);
      if (byTransfer !== (transfer !== undefined)) throw new RefundError("refund_changed");
      if (!byTransfer && !isOperatorAvailable(payment)) throw new RefundError("refund_unavailable");
      const settledAt = transfer ? transferMoment(transfer.day, order.createdAt, now) : null;

      const returnRequestId = overpayment ? undefined : what.returnRequestId;
      if (returnRequestId) {
        const request = await tx.returnRequest.findFirst({
          where: { id: returnRequestId, orderId, status: ReturnStatus.ACCEPTED },
          select: {
            items: true,
            refundHeldAt: true,
            returnEvidence: true,
            refunds: { select: { status: true } },
          },
        });
        if (!request || hasActiveRefund(request.refunds) || isRefundOnHold(request)) {
          throw new RefundError("status_changed");
        }
        // The refund settles the whole request, so it has to hold every piece it names.
        if (!coversRequest(readReturnedItems(request.items), state.items, calculation.lines)) {
          throw new RefundError("refund_not_covering");
        }
      }

      const refund = await tx.refund.create({
        data: {
          orderId,
          paymentId: payment.id,
          amountGross: calculation.amountGross,
          shippingGross: calculation.shippingGross,
          items: calculation.lines,
          overpayment,
          returnRequestId,
          // A title may name the customer whose data was already removed.
          transferReference: order.anonymizedAt ? null : transfer?.reference,
        },
        select: {
          id: true,
          orderId: true,
          paymentId: true,
          amountGross: true,
          overpayment: true,
          returnRequestId: true,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          type: "REFUND_CREATED",
          message: `refund ${refund.id}, ${refund.amountGross} grosze`,
          actor: actorLabel,
        },
      });
      await recordAudit(tx, audit, {
        action: "order.refund_create",
        entityType: "Order",
        entityId: orderId,
        before: { refundCount: state.refundCount },
        after: {
          refundId: refund.id,
          paymentId: payment.id,
          amountGross: refund.amountGross,
          shippingGross: calculation.shippingGross,
          overpayment,
          // Only whether there is one: a transfer title may hold a name.
          ...(transfer ? { transferDay: transfer.day, hasReference: !!transfer.reference } : {}),
        },
      });
      if (!settledAt) return { id: refund.id, done: false, emails: [] };
      // The admin confirmed that the transfer is out, so the refund is finished at once.
      const emails = await completeRefund(tx, refund, { actorLabel, audit, settledAt });
      return { id: refund.id, done: true, emails };
    },
  );

  if (created.done) {
    await deliverAll(created.emails);
    return { refundId: created.id, outcome: "succeeded" };
  }
  try {
    const outcome = await submitRefund(created.id, { actorLabel, audit });
    // The retry job cannot take a refund this young, but its notification may be here already.
    return { refundId: created.id, outcome: outcome === "skipped" ? "pending" : outcome };
  } catch (error) {
    // The refund is saved, so it must never look as if it was not: the job repeats the call.
    console.error(
      `[refund] ${created.id}: result not saved`,
      error instanceof Error ? error.name : "unknown",
    );
    return { refundId: created.id, outcome: "not_sent" };
  }
}

// Pieces refunded earlier in another way do not count; at least one has to be left.
function coversRequest(
  requested: readonly ReturnedItem[],
  items: readonly RefundableItem[],
  lines: readonly RefundLine[],
): boolean {
  const quantities = new Map<string, number>();
  for (const { orderItemId, quantity } of requested) {
    quantities.set(orderItemId, (quantities.get(orderItemId) ?? 0) + quantity);
  }
  const wanted = items
    .map((item) => ({
      id: item.id,
      quantity: Math.min(quantities.get(item.id) ?? 0, item.quantity - item.refundedQuantity),
    }))
    .filter(({ quantity }) => quantity > 0);
  return (
    wanted.length > 0 &&
    wanted.every(({ id, quantity }) =>
      lines.some((line) => line.orderItemId === id && line.quantity >= quantity),
    )
  );
}

function isOperatorAvailable({
  provider,
  externalId,
}: {
  provider: string;
  externalId: string | null;
}): boolean {
  if (!externalId) return false;
  try {
    return getPaymentProviderById(provider) !== null;
  } catch {
    return false;
  }
}
