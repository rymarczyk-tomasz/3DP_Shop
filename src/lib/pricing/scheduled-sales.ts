import { percentOfGrosze } from "@/lib/money";
import { inScope, scheduledSaleConfigSchema } from "@/lib/pricing/promotion-config";
import type { ScheduledSale } from "@/lib/types/pricing";

type StoredSale = {
  id: string;
  name: string;
  config: unknown;
  startsAt: Date | null;
  endsAt: Date | null;
};

// A row with a broken config lowers no price, instead of breaking every one of them.
export function readScheduledSales(rows: readonly StoredSale[]): ScheduledSale[] {
  return rows.flatMap(({ config, ...sale }) => {
    const parsed = scheduledSaleConfigSchema.safeParse(config);
    return parsed.success ? [{ ...sale, ...parsed.data }] : [];
  });
}

export function salesOfProduct(
  sales: readonly ScheduledSale[],
  product: { productId: string; categoryId: string },
): ScheduledSale[] {
  return sales.filter(({ scope }) => inScope(product, scope));
}

// Counted from the regular price, never from another promotion: they do not add up. A product
// always costs something, even one for a grosz.
export function scheduledSalePrice(priceGross: number, percent: number): number {
  return Math.max(priceGross - percentOfGrosze(priceGross, percent), 1);
}
