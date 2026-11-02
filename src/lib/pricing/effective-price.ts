import { findLowestBeforeReduction, findReductionStart } from "@/lib/pricing/omnibus";
import { findRangeAt } from "@/lib/pricing/price-timeline";
import type { PriceRange, ResolvedPrice } from "@/lib/types/pricing";

export function resolvePrice(ranges: readonly PriceRange[], now: Date): ResolvedPrice | null {
  const range = findRangeAt(ranges, now);
  if (!range) {
    return null;
  }

  const reductionStart = findReductionStart(ranges, now);
  return {
    gross: range.effectiveGross,
    regularGross: range.regularGross,
    isReduced: reductionStart !== null,
    lowestPrice30dGross: reductionStart ? findLowestBeforeReduction(ranges, reductionStart) : null,
    reducedUntil: reductionStart ? range.validTo : null,
  };
}
