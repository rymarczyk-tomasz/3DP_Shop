import { sumGrosze } from "@/lib/money";
import type {
  RefundableItem,
  RefundCalculation,
  RefundLine,
  RefundSelection,
} from "@/lib/types/refund";

export class RefundSelectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefundSelectionError";
  }
}

// Share of a line for some of its units, rounded half-up to a grosz without floats.
function shareOf(lineTotalGross: number, units: number, quantity: number): number {
  return Math.floor((2 * lineTotalGross * units + quantity) / (2 * quantity));
}

// The refund amount comes from the order snapshot, never from the current product price: each
// unit gives back its share of lineTotalGross, which already carries the discount split. The
// refund that takes the last units of a line gets the remainder, so partial refunds of one line
// add up to exactly what the customer paid for it. Shipping goes back whole or not at all.
export function calculateRefund(input: {
  items: readonly RefundableItem[];
  selections: readonly RefundSelection[];
  shipping: { gross: number; refundedGross: number; include: boolean };
}): RefundCalculation {
  const byId = new Map(input.items.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const lines: RefundLine[] = [];

  for (const { orderItemId, quantity } of input.selections) {
    const item = byId.get(orderItemId);
    if (!item) {
      throw new RefundSelectionError(`Unknown order item ${orderItemId}`);
    }
    if (seen.has(orderItemId)) {
      throw new RefundSelectionError(`Order item ${orderItemId} selected twice`);
    }
    seen.add(orderItemId);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new RefundSelectionError("Refund quantity must be a positive whole number");
    }
    const left = item.quantity - item.refundedQuantity;
    if (quantity > left) {
      throw new RefundSelectionError(`Only ${left} units of ${orderItemId} are left to refund`);
    }
    const amountGross =
      quantity === left
        ? item.lineTotalGross - item.refundedGross
        : shareOf(item.lineTotalGross, quantity, item.quantity);
    lines.push({ orderItemId, quantity, amountGross });
  }

  const shippingLeft = input.shipping.gross - input.shipping.refundedGross;
  const shippingGross = input.shipping.include ? shippingLeft : 0;
  if (input.shipping.include && shippingLeft <= 0) {
    throw new RefundSelectionError("Shipping has already been refunded");
  }

  const amountGross = sumGrosze([...lines.map((line) => line.amountGross), shippingGross]);
  if (amountGross <= 0) {
    throw new RefundSelectionError("A refund needs at least one item or the shipping");
  }
  return { lines, shippingGross, amountGross };
}
