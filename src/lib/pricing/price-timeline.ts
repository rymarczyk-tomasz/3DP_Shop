import { PriceSource } from "@/generated/prisma/enums";
import { scheduledSalePrice } from "@/lib/pricing/scheduled-sales";
import type {
  PriceRange,
  ProductPricing,
  ScheduledSale,
  StoredPriceRange,
} from "@/lib/types/pricing";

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

type Reduction = Pick<PriceRange, "effectiveGross" | "source" | "promotionId"> & {
  from: Date | null;
  to: Date | null;
};

// The sale price of the product itself and the scheduled sales that cover it, the best first. The
// lowest price wins and promotions never add up. At the same price the product's own comes first,
// then the id decides, so a repeated rebuild gives the same timeline.
function reductionsOf(product: ProductPricing, sales: readonly ScheduledSale[]): Reduction[] {
  const { priceGross, salePriceGross, saleStartsAt, saleEndsAt } = product;
  const own: Reduction[] =
    salePriceGross === null
      ? []
      : [
          {
            effectiveGross: salePriceGross,
            source: PriceSource.PRODUCT_SALE,
            promotionId: null,
            from: saleStartsAt,
            to: saleEndsAt,
          },
        ];
  const scheduled = sales
    .map(({ id, percent, startsAt, endsAt }): Reduction => ({
      effectiveGross: scheduledSalePrice(priceGross, percent),
      source: PriceSource.AUTO_PROMOTION,
      promotionId: id,
      from: startsAt,
      to: endsAt,
    }))
    .sort((a, b) => ((a.promotionId ?? "") < (b.promotionId ?? "") ? -1 : 1));
  return (
    [...own, ...scheduled]
      .filter(({ effectiveGross }) => effectiveGross < priceGross)
      // A stable sort keeps the order above for equal prices.
      .sort((a, b) => a.effectiveGross - b.effectiveGross)
  );
}

// The prices from `now` on: one range for every stretch between two moments when a promotion
// starts or ends.
export function buildFutureRanges(
  product: ProductPricing,
  now: Date,
  sales: readonly ScheduledSale[] = [],
): [PriceRange, ...PriceRange[]] {
  const { priceGross } = product;
  const reductions = reductionsOf(product, sales);

  const rangeFrom = (validFrom: Date): PriceRange => {
    const best = reductions.find(
      ({ from, to }) => (from === null || from <= validFrom) && (to === null || validFrom < to),
    );
    return {
      effectiveGross: best?.effectiveGross ?? priceGross,
      regularGross: priceGross,
      source: best?.source ?? PriceSource.BASE,
      promotionId: best?.promotionId ?? null,
      validFrom,
      validTo: null,
    };
  };

  const changes = reductions
    .flatMap(({ from, to }) => [from, to])
    .filter((date): date is Date => date !== null && date > now)
    .sort((a, b) => a.getTime() - b.getTime());

  let last = rangeFrom(now);
  const ranges: [PriceRange, ...PriceRange[]] = [last];
  for (const change of changes) {
    const next = rangeFrom(change);
    if (hasSamePrice(last, next)) continue;
    last.validTo = change;
    ranges.push(next);
    last = next;
  }
  return ranges;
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
  sales: readonly ScheduledSale[] = [],
): TimelinePlan {
  const [next, ...following] = buildFutureRanges(product, now, sales);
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
