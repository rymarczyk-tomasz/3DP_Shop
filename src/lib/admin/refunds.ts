import type { Prisma } from "@/generated/prisma/client";
import { PaymentStatus } from "@/generated/prisma/enums";
import {
  isTransfer,
  mayBeResolvedAsFailed,
  readRefundLines,
  refundOrderSelect,
  refundState,
} from "@/lib/orders/refund-state";
import type { AdminRefunds } from "@/lib/types/admin-refunds";
import { warsawDayKey } from "@/lib/warsaw-day";

export const adminRefundsSelect = {
  ...refundOrderSelect,
  createdAt: true,
  anonymizedAt: true,
  refunds: {
    orderBy: { createdAt: "desc" },
    select: {
      ...refundOrderSelect.refunds.select,
      id: true,
      externalId: true,
      createdAt: true,
      lastAttemptAt: true,
      heldAt: true,
      attempts: true,
      settledAt: true,
      transferReference: true,
      returnRequest: { select: { number: true } },
    },
  },
} satisfies Prisma.OrderSelect;

type RefundsOrder = Prisma.OrderGetPayload<{ select: typeof adminRefundsSelect }>;

// The refund section of the panel, from the same state the server checks a new refund against.
export function toAdminRefunds(order: RefundsOrder, now = new Date()): AdminRefunds {
  const state = refundState(order);
  const names = new Map(order.items.map(({ id, name }) => [id, name]));
  const somethingLeft =
    state.items.some(({ quantity, refundedQuantity }) => refundedQuantity < quantity) ||
    state.shipping.refundedGross < state.shipping.gross;
  return {
    refunds: order.refunds.map((refund) => ({
      id: refund.id,
      amountGross: refund.amountGross,
      shippingGross: refund.shippingGross,
      lines: readRefundLines(refund.items).map(({ orderItemId, quantity }) => ({
        orderItemId,
        quantity,
        name: names.get(orderItemId) ?? "",
      })),
      overpayment: refund.overpayment,
      status: refund.status,
      createdAt: refund.createdAt,
      settledAt: refund.settledAt,
      transferReference: refund.transferReference,
      returnNumber: refund.returnRequest?.number ?? null,
      waiting:
        refund.status === PaymentStatus.PENDING
          ? refund.externalId
            ? "operator"
            : refund.heldAt
              ? "held"
              : "queued"
          : null,
      heldAt: refund.heldAt,
      conflict:
        refund.heldAt !== null && refund.attempts > 0 && refund.status !== PaymentStatus.FAILED,
      canFail: mayBeResolvedAsFailed(refund, now),
    })),
    form:
      state.payment && state.payment.leftGross > 0 && somethingLeft
        ? {
            byTransfer: isTransfer(state.payment),
            items: state.items,
            shipping: state.shipping,
          }
        : null,
    overpayments: state.overpayments.map((payment) => ({
      paymentId: payment.id,
      amountGross: payment.leftGross,
      byTransfer: isTransfer(payment),
    })),
    refundCount: state.refundCount,
    keepsReference: order.anonymizedAt === null,
    transferDays: { min: warsawDayKey(order.createdAt), max: warsawDayKey(now) },
  };
}
