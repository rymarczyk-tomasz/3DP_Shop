import { OrderStatus, ReturnStatus, type PaymentStatus } from "@/generated/prisma/enums";
import { refundedQuantities } from "@/lib/orders/refund-state";
import { readReturnedItems } from "@/lib/returns/eligibility";

// Who may write a review and who is asked for one (docs/REQUIREMENTS.md, "Opinie"). Pure
// functions, so the rules are tested apart from the database.

const day = 24 * 60 * 60 * 1000;

export const requestAfterDays = 7;
// Later than this nobody is asked any more, whatever held the e-mail up.
export const requestUntilDays = 30;

// The bounds of the delivery date for a request sent now.
export const deliveredForRequest = (now: Date) => ({
  from: new Date(now.getTime() - requestUntilDays * day),
  to: new Date(now.getTime() - requestAfterDays * day),
});

// The first moment the request of an order may go out. One that came while reviews were off is
// skipped for good.
export function isRequestDue(deliveredAt: Date, enabledSince: Date, now: Date): boolean {
  const { from, to } = deliveredForRequest(now);
  return (
    deliveredAt >= from &&
    deliveredAt <= to &&
    deliveredAt.getTime() + requestAfterDays * day >= enabledSince.getTime()
  );
}

// Whoever got the goods may judge them, also after giving them back: leaving those customers out
// would make the ratings look better than they are.
export const reviewableStatuses: OrderStatus[] = [OrderStatus.DELIVERED, OrderStatus.REFUNDED];

export const openReturnStatuses: ReturnStatus[] = [ReturnStatus.NEW, ReturnStatus.ACCEPTED];

type OrderLine = { id: string; productId: string | null; quantity: number };

// The products of which the customer kept at least one piece.
export function keptProductIds(
  items: readonly OrderLine[],
  returns: readonly { status: ReturnStatus; items: unknown }[],
  refunds: readonly { status: PaymentStatus; items: unknown }[],
): string[] {
  const returned = new Map<string, number>();
  for (const request of returns) {
    if (request.status !== ReturnStatus.REFUNDED) continue;
    for (const { orderItemId, quantity } of readReturnedItems(request.items)) {
      returned.set(orderItemId, (returned.get(orderItemId) ?? 0) + quantity);
    }
  }
  // Usually the same pieces, once as a return and once as its refund.
  const refunded = refundedQuantities(refunds);
  const kept = items.filter(
    ({ id, quantity }) => quantity > Math.max(returned.get(id) ?? 0, refunded.get(id) ?? 0),
  );
  return [...new Set(kept.flatMap(({ productId }) => productId ?? []))];
}
