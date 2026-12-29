import { resolvePrice } from "@/lib/pricing/effective-price";
import { planTimelineRebuild } from "@/lib/pricing/price-timeline";
import type { PriceRange, ProductPricing, StoredPriceRange } from "@/lib/types/pricing";
import { addDays, warsawDayKey, warsawDayStart } from "@/lib/warsaw-day";

// The dates of a promotion as Polish calendar days, both included. An empty day means "from now"
// or "until switched off".
export type SaleDays = { from: string; to: string };

export type SaleDates = Pick<ProductPricing, "saleStartsAt" | "saleEndsAt">;

export function toSaleDays({ saleStartsAt, saleEndsAt }: SaleDates): SaleDays {
  return {
    from: saleStartsAt ? warsawDayKey(saleStartsAt) : "",
    // The end is the first moment without the promotion, midnight after the last day.
    to: saleEndsAt ? warsawDayKey(new Date(saleEndsAt.getTime() - 1)) : "",
  };
}

// The dates of a promotion that runs or is planned. One that is over has none: the form opens it
// as switched off, and a new one never takes over its old end.
export function currentSaleDates(product: ProductPricing, now: Date): SaleDates | null {
  const { salePriceGross, saleStartsAt, saleEndsAt } = product;
  if (salePriceGross === null || (saleEndsAt !== null && saleEndsAt <= now)) return null;
  return { saleStartsAt, saleEndsAt };
}

export const noSaleDates: SaleDates = { saleStartsAt: null, saleEndsAt: null };

// A day that did not change keeps its exact time, which may come from outside the form.
export function toSaleDates({ from, to }: SaleDays, saved: SaleDates): SaleDates {
  const before = toSaleDays(saved);
  return {
    saleStartsAt: from === before.from ? saved.saleStartsAt : from ? warsawDayStart(from) : null,
    saleEndsAt: to === before.to ? saved.saleEndsAt : to ? warsawDayStart(addDays(to, 1)) : null,
  };
}

// What the shop will show for the promotion in the form: the lowest price from 30 days before it
// starts. The same plan and the same rules as the save, so the form never promises another
// amount. Null without a promotion.
export function previewLowestPrice(
  existing: readonly StoredPriceRange[],
  pricing: ProductPricing,
  now: Date,
): number | null {
  const { deleteIds, setValidTo, create } = planTimelineRebuild(existing, pricing, now);
  const kept = existing
    .filter(({ id }) => !deleteIds.includes(id))
    .map((range): PriceRange =>
      range.id === setValidTo?.id ? { ...range, validTo: setValidTo.validTo } : range,
    );
  const { saleStartsAt } = pricing;
  const start = saleStartsAt && saleStartsAt > now ? saleStartsAt : now;
  return resolvePrice([...kept, ...create], start)?.lowestPrice30dGross ?? null;
}
