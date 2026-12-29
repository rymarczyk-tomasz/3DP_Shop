import { OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { issueInvoicesAfterResponse } from "@/lib/invoices/issue";
import { queueInvoiceOfPaidOrder } from "@/lib/invoices/queue";
import { restoreDiscountRedemption } from "@/lib/orders/discount-redemption";
import { receivedPaymentStatuses } from "@/lib/orders/refund-state";
import { transitionOrder } from "@/lib/orders/status";
import { notifySafely, orderNotifications, queueNewOrderEmail } from "@/lib/notifications/orders";

export type PaymentReference = { paymentId: string } | { provider: string; externalId: string };

export type PaymentAudit = {
  actor: AuditActor;
  action: "order.transfer_confirm" | "order.payment_found";
};

export type MarkOrderPaidInput = {
  payment: PaymentReference;
  // As reported by the operator, or the order total when the admin confirms a bank transfer.
  amountGross: number;
  currency: string;
  // Recorded in OrderEvent.actor: "webhook:<provider>" or "admin:<user id>".
  actorLabel: string;
  // When an admin's action led here; the audit row lands in the same transaction.
  audit?: PaymentAudit;
  now?: Date;
};

export type MarkOrderPaidResult =
  | "paid"
  | "late_payment_restored"
  | "already_paid"
  | "duplicate_payment"
  | "amount_mismatch"
  | "unknown_payment";

function paymentWhere(reference: PaymentReference) {
  return "paymentId" in reference
    ? { id: reference.paymentId }
    : { provider_externalId: { provider: reference.provider, externalId: reference.externalId } };
}

// The one path to PAID, for webhooks and for the admin panel alike (docs/ARCHITECTURE.md,
// section 4). A payment is never rejected or lost: a late one revives a cancelled order.
export async function markOrderPaid({
  payment: reference,
  amountGross,
  currency,
  actorLabel,
  audit,
  now = new Date(),
}: MarkOrderPaidInput): Promise<MarkOrderPaidResult> {
  const outcome = await db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: paymentWhere(reference),
      select: { id: true, orderId: true, status: true, amountGross: true },
    });
    if (!payment) {
      return { result: "unknown_payment" as const, orderId: null };
    }

    // Webhook retries and a parallel admin click wait here and then see SUCCEEDED.
    const [order] = await tx.$queryRaw<{ status: OrderStatus; paymentMethod: PaymentMethod }[]>`
      SELECT "status", "paymentMethod" FROM "Order" WHERE "id" = ${payment.orderId} FOR UPDATE`;
    const latest = await tx.payment.findUniqueOrThrow({
      where: { id: payment.id },
      select: { status: true },
    });
    if (!order) {
      throw new Error(`Payment ${payment.id} points at a missing order`);
    }
    // A refunded payment was paid once too: a repeated notification must not count it again.
    if (receivedPaymentStatuses.includes(latest.status)) {
      return { result: "already_paid" as const, orderId: payment.orderId };
    }

    if (amountGross !== payment.amountGross || currency !== "PLN") {
      await tx.orderEvent.create({
        data: {
          orderId: payment.orderId,
          type: "PAYMENT_AMOUNT_MISMATCH",
          message: `expected ${payment.amountGross} PLN, received ${amountGross} ${currency}`,
          actor: actorLabel,
        },
      });
      return { result: "amount_mismatch" as const, orderId: payment.orderId };
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.SUCCEEDED, receivedAt: now },
    });
    const recordConfirmation = async (after: OrderStatus) => {
      if (!audit) return;
      await recordAudit(tx, audit.actor, {
        action: audit.action,
        entityType: "Order",
        entityId: payment.orderId,
        before: { status: order.status },
        after: { status: after, amountGross },
      });
    };

    if (order.status === OrderStatus.AWAITING_PAYMENT || order.status === OrderStatus.CANCELLED) {
      const late = order.status === OrderStatus.CANCELLED;
      await transitionOrder(tx, {
        orderId: payment.orderId,
        from: order.status,
        to: OrderStatus.PAID,
        actor: "system",
        actorLabel,
        eventType: late ? "LATE_PAYMENT" : "PAID",
        data: { paidAt: now },
      });
      if (late) {
        await restoreDiscountRedemption(tx, payment.orderId);
      } else if (order.paymentMethod !== PaymentMethod.BANK_TRANSFER) {
        // A transfer order was announced when it was placed, and a late payment has its own e-mail.
        await queueNewOrderEmail(tx, payment.orderId);
      }
      await queueInvoiceOfPaidOrder(tx, payment.orderId);
      await recordConfirmation(OrderStatus.PAID);
      return {
        result: late ? ("late_payment_restored" as const) : ("paid" as const),
        orderId: payment.orderId,
      };
    }

    // Already paid by another payment, or further along: keep the money on record for a refund.
    await tx.orderEvent.create({
      data: {
        orderId: payment.orderId,
        type: "DUPLICATE_PAYMENT",
        message: `order was ${order.status}`,
        actor: actorLabel,
      },
    });
    await recordConfirmation(order.status);
    return { result: "duplicate_payment" as const, orderId: payment.orderId };
  });

  const { result, orderId } = outcome;
  if (orderId) {
    if (result === "paid" || result === "late_payment_restored") {
      await notifySafely(() => orderNotifications.orderPaid(orderId));
      if (result === "late_payment_restored") {
        await notifySafely(() => orderNotifications.adminLatePayment(orderId));
      } else {
        await notifySafely(() => orderNotifications.adminNewOrder(orderId));
      }
      await issueInvoicesAfterResponse(orderId);
    } else if (result === "amount_mismatch" || result === "duplicate_payment") {
      console.warn(`Payment problem on order ${orderId}: ${result}`);
      await notifySafely(() => orderNotifications.adminPaymentProblem(orderId, result));
    }
  }
  return result;
}

export type MarkPaymentFailedResult = "failed" | "ignored" | "unknown_payment";

// The order keeps waiting: the customer may retry until the payment deadline.
export async function markPaymentFailed(
  reference: PaymentReference,
  actorLabel: string,
): Promise<MarkPaymentFailedResult> {
  return db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: paymentWhere(reference),
      select: { id: true, orderId: true },
    });
    if (!payment) {
      return "unknown_payment";
    }
    const { count } = await tx.payment.updateMany({
      where: { id: payment.id, status: PaymentStatus.PENDING },
      data: { status: PaymentStatus.FAILED },
    });
    if (count === 0) {
      return "ignored";
    }
    await tx.orderEvent.create({
      data: { orderId: payment.orderId, type: "PAYMENT_FAILED", actor: actorLabel },
    });
    return "failed";
  });
}
