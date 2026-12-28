import { PaymentStatus, type ReturnEvidence } from "@/generated/prisma/enums";
import { readReturnedItems } from "@/lib/returns/eligibility";

// Shared by the buttons of the panel and by the server, which checks them again under the lock.

// A refund of the request that is done or on its way.
export const hasActiveRefund = (refunds: readonly { status: PaymentStatus }[]): boolean =>
  refunds.some(({ status }) => status !== PaymentStatus.FAILED);

// Held until the goods or a proof of sending arrive. The admin may end the hold sooner.
export const isRefundOnHold = (request: {
  refundHeldAt: Date | null;
  returnEvidence: ReturnEvidence | null;
}): boolean => request.refundHeldAt !== null && request.returnEvidence === null;

type OrderItem = { id: string; quantity: number };
type Quantities = ReadonlyMap<string, number>;

// Pieces per order item, from ReturnRequest.items.
function requestedQuantities(items: unknown): Quantities {
  const quantities = new Map<string, number>();
  for (const { orderItemId, quantity } of readReturnedItems(items)) {
    quantities.set(orderItemId, (quantities.get(orderItemId) ?? 0) + quantity);
  }
  return quantities;
}

// Whether a refund settles a whole request. Pieces whose money already went out another way do not
// count; those in a refund that may still fail do. At least one piece has to be left.
export function coversRequest(
  requestItems: unknown,
  orderItems: readonly OrderItem[],
  settled: Quantities,
  refund: Quantities,
): boolean {
  const requested = requestedQuantities(requestItems);
  const wanted = orderItems
    .map(({ id, quantity }) => ({
      id,
      quantity: Math.min(requested.get(id) ?? 0, quantity - (settled.get(id) ?? 0)),
    }))
    .filter(({ quantity }) => quantity > 0);
  return wanted.length > 0 && wanted.every(({ id, quantity }) => (refund.get(id) ?? 0) >= quantity);
}

// Whether a refund would take pieces a held request waits for. `taken`: every piece refunded or on
// its way, this refund included.
export function takesHeldPieces(
  requestItems: unknown,
  orderItems: readonly OrderItem[],
  taken: Quantities,
  refund: Quantities,
): boolean {
  const requested = requestedQuantities(requestItems);
  return orderItems.some(
    ({ id, quantity }) =>
      (refund.get(id) ?? 0) > 0 && quantity - (taken.get(id) ?? 0) < (requested.get(id) ?? 0),
  );
}
