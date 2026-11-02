import { PriceSource } from "@/generated/prisma/enums";
import type { PriceRange, ProductPricing, StoredPriceRange } from "@/lib/types/pricing";

export type TimelinePlan = {
  deleteIds: string[];
  // The range running at `now`: closed at `now`, or stretched when the price stays the same.
  setValidTo: { id: string; validTo: Date | null } | null;
  create: PriceRange[];
};

export function findRangeAt<T extends Pick<PriceRange, "validFrom" | "validTo">>(
  ranges: readonly T[],
  at: Date,
): T | null {
  return (
    ranges.find(
      (range) => range.validFrom <= at && (range.validTo === null || at < range.validTo),
    ) ?? null
  );
}

// AUTO_PROMOTION ranges join in stage 12, once the SCHEDULED_SALE config has a defined shape.
export function buildFutureRanges(
  product: ProductPricing,
  now: Date,
): [PriceRange, ...PriceRange[]] {
  const { priceGross, salePriceGross, saleStartsAt, saleEndsAt } = product;

  const baseRange = (validFrom: Date, validTo: Date | null): PriceRange => ({
    effectiveGross: priceGross,
    regularGross: priceGross,
    source: PriceSource.BASE,
    promotionId: null,
    validFrom,
    validTo,
  });

  const saleStart = saleStartsAt && saleStartsAt > now ? saleStartsAt : now;
  const hasUpcomingSale =
    salePriceGross !== null &&
    salePriceGross < priceGross &&
    (saleEndsAt === null || saleEndsAt > saleStart);

  if (!hasUpcomingSale) {
    return [baseRange(now, null)];
  }

  const saleRange: PriceRange = {
    effectiveGross: salePriceGross,
    regularGross: priceGross,
    source: PriceSource.PRODUCT_SALE,
    promotionId: null,
    validFrom: saleStart,
    validTo: saleEndsAt,
  };
  const afterSale = saleEndsAt ? [baseRange(saleEndsAt, null)] : [];

  return saleStart > now
    ? [baseRange(now, saleStart), saleRange, ...afterSale]
    : [saleRange, ...afterSale];
}

function hasSamePrice(a: PriceRange, b: PriceRange): boolean {
  return (
    a.effectiveGross === b.effectiveGross &&
    a.regularGross === b.regularGross &&
    a.source === b.source &&
    a.promotionId === b.promotionId
  );
}

// Only ranges from `now` onwards change, so the past keeps its real dates. A range running at
// `now` with an unchanged price is kept, which preserves the true start of a reduction.
export function planTimelineRebuild(
  existing: readonly StoredPriceRange[],
  product: ProductPricing,
  now: Date,
): TimelinePlan {
  const [next, ...following] = buildFutureRanges(product, now);
  const current = findRangeAt(existing, now);
  const deleteIds = existing
    .filter((range) => range.validFrom >= now && range.id !== current?.id)
    .map((range) => range.id);

  if (current && hasSamePrice(current, next)) {
    return {
      deleteIds,
      setValidTo: { id: current.id, validTo: next.validTo },
      create: following,
    };
  }

  const create = [next, ...following];
  if (!current) {
    return { deleteIds, setValidTo: null, create };
  }

  // Closing a range that starts at `now` would leave it empty.
  return current.validFrom.getTime() === now.getTime()
    ? { deleteIds: [...deleteIds, current.id], setValidTo: null, create }
    : { deleteIds, setValidTo: { id: current.id, validTo: now }, create };
}
