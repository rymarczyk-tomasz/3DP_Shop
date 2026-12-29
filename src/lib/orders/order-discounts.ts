import { z } from "zod";
import { orderContent } from "@/content/pl/order";
import { sumGrosze } from "@/lib/money";

const promotionDiscountsSchema = z.array(
  z.object({ id: z.string(), name: z.string(), amountGross: z.number().int().nonnegative() }),
);

export type OrderDiscount = { label: string; amountGross: number };

// What the discount of an order is made of, from its snapshot: the bundle discounts under the name
// they had when the order was placed, then the discount code. The rows add up to discountGross;
// orders older than the snapshot have one row.
export function readOrderDiscounts(order: {
  discountGross: number;
  discountCode: string | null;
  promotionDiscounts: unknown;
}): OrderDiscount[] {
  const { discountGross, discountCode } = order;
  const parsed = promotionDiscountsSchema.safeParse(order.promotionDiscounts ?? []);
  const stored = parsed.data ?? [];
  const byPromotions = sumGrosze(stored.map(({ amountGross }) => amountGross));
  const promotions = byPromotions <= discountGross ? stored : [];
  const rest = promotions.length > 0 ? discountGross - byPromotions : discountGross;
  return [
    ...promotions.map(({ name, amountGross }) => ({ label: name, amountGross })),
    ...(rest > 0 ? [{ label: orderContent.items.discount(discountCode), amountGross: rest }] : []),
  ];
}
