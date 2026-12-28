import { resolvePrice } from "@/lib/pricing/effective-price";
import { toDateRange, toDayRange, type DateRange, type DayRange } from "@/lib/pricing/day-range";
import { planTimelineRebuild } from "@/lib/pricing/price-timeline";
import type {
  PriceRange,
  ProductPricing,
  ScheduledSale,
  StoredPriceRange,
} from "@/lib/types/pricing";

// The sale price set by hand in the product form.

export type SaleDates = Pick<ProductPricing, "saleStartsAt" | "saleEndsAt">;

const toRange = ({ saleStartsAt, saleEndsAt }: SaleDates): DateRange => ({
  startsAt: saleStartsAt,
  endsAt: saleEndsAt,
});

export const toSaleDays = (dates: SaleDates): DayRange => toDayRange(toRange(dates));

// The dates of a promotion that runs or is planned. One that is over has none: the form opens it
// as switched off, and a new one never takes over its old end.
export function currentSaleDates(product: ProductPricing, now: Date): SaleDates | null {
  const { salePriceGross, saleStartsAt, saleEndsAt } = product;
  if (salePriceGross === null || (saleEndsAt !== null && saleEndsAt <= now)) return null;
  return { saleStartsAt, saleEndsAt };
}

export const noSaleDates: SaleDates = { saleStartsAt: null, saleEndsAt: null };

export function toSaleDates(days: DayRange, saved: SaleDates): SaleDates {
  const { startsAt, endsAt } = toDateRange(days, toRange(saved));
  return { saleStartsAt: startsAt, saleEndsAt: endsAt };
}

// What the shop will show for the promotion in the form: the lowest price from 30 days before it
// starts. The same plan and the same rules as the save, so the form never promises another
// amount. `sales` are the scheduled ones that cover the product. Null without a promotion.
export function previewLowestPrice(
  existing: readonly StoredPriceRange[],
  pricing: ProductPricing,
  now: Date,
  sales: readonly ScheduledSale[] = [],
): number | null {
  const { deleteIds, setValidTo, create } = planTimelineRebuild(existing, pricing, now, sales);
  const kept = existing
    .filter(({ id }) => !deleteIds.includes(id))
    .map((range): PriceRange =>
      range.id === setValidTo?.id ? { ...range, validTo: setValidTo.validTo } : range,
    );
  const { saleStartsAt } = pricing;
  const start = saleStartsAt && saleStartsAt > now ? saleStartsAt : now;
  return resolvePrice([...kept, ...create], start)?.lowestPrice30dGross ?? null;
}
