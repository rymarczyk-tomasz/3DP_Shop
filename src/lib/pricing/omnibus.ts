import { findRangeAt } from "@/lib/pricing/price-timeline";
import type { PriceRange } from "@/lib/types/pricing";

const omnibusWindowMs = 30 * 24 * 60 * 60 * 1000;

function isReduced(range: PriceRange): boolean {
  return range.effectiveGross < range.regularGross;
}

const isSamePromotion = (a: PriceRange, b: PriceRange) =>
  a.source === b.source && a.promotionId === b.promotionId;

// A promotion that only gets deeper is one reduction, so its new price still compares with the
// price from before it began. Another promotion right after it is a reduction of its own, and so
// is a price that went up: both compare with what customers paid until that moment
// (docs/LEGAL-TODO.md, section 12).
export function findReductionStart(ranges: readonly PriceRange[], at: Date): Date | null {
  const current = findRangeAt(ranges, at);
  if (!current || !isReduced(current)) {
    return null;
  }

  let first = current;
  for (;;) {
    const { validFrom } = first;
    const previous = ranges.find((range) => range.validTo?.getTime() === validFrom.getTime());
    if (
      !previous ||
      !isReduced(previous) ||
      !isSamePromotion(previous, first) ||
      previous.effectiveGross < first.effectiveGross
    ) {
      return validFrom;
    }
    first = previous;
  }
}

export function findLowestBeforeReduction(
  ranges: readonly PriceRange[],
  reductionStart: Date,
): number | null {
  const windowStart = new Date(reductionStart.getTime() - omnibusWindowMs);
  const inWindow = ranges.filter(
    (range) =>
      range.validFrom < reductionStart && (range.validTo === null || range.validTo > windowStart),
  );

  // A product on sale since its first day: the lowest price since sales began is the sale price.
  const candidates =
    inWindow.length > 0
      ? inWindow
      : ranges.filter((range) => range.validFrom.getTime() === reductionStart.getTime());
  return candidates.length > 0
    ? Math.min(...candidates.map((range) => range.effectiveGross))
    : null;
}
