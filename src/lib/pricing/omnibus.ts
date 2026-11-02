import { findRangeAt } from "@/lib/pricing/price-timeline";
import type { PriceRange } from "@/lib/types/pricing";

const omnibusWindowMs = 30 * 24 * 60 * 60 * 1000;

function isReduced(range: PriceRange): boolean {
  return range.effectiveGross < range.regularGross;
}

// Directly adjoining reduced ranges count as one reduction, so a deeper price mid-sale still
// compares with the price from before the sale began.
export function findReductionStart(ranges: readonly PriceRange[], at: Date): Date | null {
  const current = findRangeAt(ranges, at);
  if (!current || !isReduced(current)) {
    return null;
  }

  let start = current.validFrom;
  for (;;) {
    const startTime = start.getTime();
    const previous = ranges.find(
      (range) => range.validTo?.getTime() === startTime && isReduced(range),
    );
    if (!previous) {
      return start;
    }
    start = previous.validFrom;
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
