import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { sumGrosze } from "@/lib/money";
import { canTransition } from "@/lib/orders/status";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import type { RefundableItem, RefundLine } from "@/lib/types/refund";

// What may still be refunded on one order. Pure functions over the rows below, so the panel shows
// exactly what the server accepts under the lock.

export const refundOrderSelect = {
  status: true,
  totalGross: true,
  shippingGross: true,
  items: {
    orderBy: { id: "asc" },
    select: { id: true, name: true, quantity: true, lineTotalGross: true },
  },
  payments: {
    // By arrival: the first payment paid the order. Rows without a date are older than the column.
    orderBy: [{ receivedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, provider: true, externalId: true, status: true, amountGross: true },
  },
  refunds: {
    select: {
      paymentId: true,
      amountGross: true,
      shippingGross: true,
      items: true,
      overpayment: true,
      status: true,
    },
  },
} satisfies Prisma.OrderSelect;

export type RefundOrder = Prisma.OrderGetPayload<{ select: typeof refundOrderSelect }>;

type RefundItems = { items: unknown; status: PaymentStatus };

const refundLinesSchema = z.array(
  z.object({ orderItemId: z.string(), quantity: z.number().int(), amountGross: z.number().int() }),
);

export const readRefundLines = (items: unknown): RefundLine[] => refundLinesSchema.parse(items);

// The payment statuses of money the shop has received, whatever happened to it later.
export const receivedPaymentStatuses: readonly PaymentStatus[] = [
  PaymentStatus.SUCCEEDED,
  PaymentStatus.PARTIALLY_REFUNDED,
  PaymentStatus.REFUNDED,
];

// A refund on its way takes its money and pieces, exactly like a finished one.
const counts = ({ status }: { status: PaymentStatus }) => status !== PaymentStatus.FAILED;

// Pieces given back per order item, by refunds that are done or on their way.
export function refundedQuantities(refunds: readonly RefundItems[]): Map<string, number> {
  const quantities = new Map<string, number>();
  for (const { orderItemId, quantity } of refunds
    .filter(counts)
    .flatMap(({ items }) => readRefundLines(items))) {
    quantities.set(orderItemId, (quantities.get(orderItemId) ?? 0) + quantity);
  }
  return quantities;
}

// The order items without the pieces that are refunded or about to be: what is still to be made and
// sent.
export function unrefundedItems<T extends { id: string; quantity: number }>(
  items: readonly T[],
  refunds: readonly RefundItems[],
): T[] {
  const refunded = refundedQuantities(refunds);
  return items
    .map((item) => ({ ...item, quantity: item.quantity - (refunded.get(item.id) ?? 0) }))
    .filter(({ quantity }) => quantity > 0);
}

// Every piece is refunded, so nothing may be made or sent any more, even while the operator is
// still working on the refund.
export function isNothingLeftToShip(
  items: readonly { id: string; quantity: number }[],
  refunds: readonly RefundItems[],
): boolean {
  return items.length > 0 && unrefundedItems(items, refunds).length === 0;
}

// Some pieces are in a refund that may still fail, so nobody knows yet what belongs in the parcel.
// A refund of the delivery or of a second payment names no pieces.
export const hasPendingPieces = (refunds: readonly RefundItems[]): boolean =>
  refunds.some(
    ({ status, items }) => status === PaymentStatus.PENDING && readRefundLines(items).length > 0,
  );

export type ShippingBlock = "nothing_left" | "refund_pending";

export function shippingBlock(
  items: readonly { id: string; quantity: number }[],
  refunds: readonly RefundItems[],
): ShippingBlock | null {
  if (isNothingLeftToShip(items, refunds)) return "nothing_left";
  return hasPendingPieces(refunds) ? "refund_pending" : null;
}

export type RefundPayment = RefundOrder["payments"][number] & { leftGross: number };

export type RefundState = {
  items: (RefundableItem & { name: string })[];
  shipping: { gross: number; refundedGross: number };
  // The payment the order was paid with; null when nothing can be refunded for the order itself.
  payment: RefundPayment | null;
  // Other payments the shop received for the same order and still holds.
  overpayments: RefundPayment[];
  // Refunds ever ordered, failed ones included. The form sends back the value it was opened with.
  // It only grows, so a repeated request or an outdated page never refunds the same thing again.
  refundCount: number;
};

export function refundState(order: RefundOrder): RefundState {
  const refunds = order.refunds.filter(counts);
  const goods = refunds.filter(({ overpayment }) => !overpayment);
  const lines = goods.flatMap(({ items }) => readRefundLines(items));

  const payments = order.payments
    .filter(({ status }) => receivedPaymentStatuses.includes(status))
    .map((payment) => ({
      ...payment,
      leftGross:
        payment.amountGross -
        sumGrosze(
          refunds
            .filter(({ paymentId }) => paymentId === payment.id)
            .map(({ amountGross }) => amountGross),
        ),
    }));
  // An older payment may arrive after a newer one was already used for a refund.
  const main =
    payments.find(({ id }) => goods.some(({ paymentId }) => paymentId === id)) ??
    payments.find(({ id }) => !refunds.some(({ paymentId }) => paymentId === id)) ??
    null;

  return {
    items: order.items.map((item) => {
      const own = lines.filter(({ orderItemId }) => orderItemId === item.id);
      return {
        ...item,
        refundedQuantity: own.reduce((sum, { quantity }) => sum + quantity, 0),
        refundedGross: sumGrosze(own.map(({ amountGross }) => amountGross)),
      };
    }),
    shipping: {
      gross: order.shippingGross,
      refundedGross: sumGrosze(goods.map(({ shippingGross }) => shippingGross)),
    },
    payment: main && canTransition(order.status, OrderStatus.REFUNDED, "admin") ? main : null,
    overpayments: payments.filter(({ id, leftGross }) => id !== main?.id && leftGross > 0),
    refundCount: order.refunds.length,
  };
}

export const isTransfer = ({ provider }: { provider: string }) =>
  provider === manualPaymentProviderId;

// Without any answer the operator may still show the refund later. Recording it as failed too
// early would free its money for a second one.
const unansweredMs = 24 * 60 * 60 * 1000;
const sinceLastCallMs = 60 * 60 * 1000;

export function mayBeResolvedAsFailed(
  refund: {
    externalId: string | null;
    createdAt: Date;
    lastAttemptAt: Date | null;
    heldAt: Date | null;
  },
  now: Date,
): boolean {
  // Answered, or held before the first call.
  if (refund.externalId || (refund.heldAt && !refund.lastAttemptAt)) return true;
  const lastCall = refund.lastAttemptAt ?? refund.createdAt;
  return (
    now.getTime() - refund.createdAt.getTime() >= unansweredMs &&
    now.getTime() - lastCall.getTime() >= sinceLastCallMs
  );
}

// For the functions that make or send the order. The caller holds the lock on the order row.
export async function readShippingBlock(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<ShippingBlock | null> {
  const items = await tx.orderItem.findMany({
    where: { orderId },
    select: { id: true, quantity: true },
  });
  const refunds = await tx.refund.findMany({
    where: { orderId },
    select: { items: true, status: true },
  });
  return shippingBlock(items, refunds);
}
