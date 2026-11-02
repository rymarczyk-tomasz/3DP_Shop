import { getProductBadge } from "@/lib/catalog/badges";
import { getDispatchDays } from "@/lib/orders/dispatch-time";
import { resolvePrice } from "@/lib/pricing/effective-price";
import type { CatalogProduct, CatalogProductRecord, PriceRangeRecord } from "@/lib/types/catalog";
import type { PriceRange, ResolvedPrice } from "@/lib/types/pricing";

function reviveRange(range: PriceRangeRecord): PriceRange {
  return {
    ...range,
    validFrom: new Date(range.validFrom),
    validTo: range.validTo ? new Date(range.validTo) : null,
  };
}

export function resolveRecordPrice(
  ranges: readonly PriceRangeRecord[],
  now: Date,
): ResolvedPrice | null {
  return resolvePrice(ranges.map(reviveRange), now);
}

// The price comes from the cached ranges and the current time, so a cached record is never stale.
export function toCatalogProduct(record: CatalogProductRecord, now: Date): CatalogProduct | null {
  const { priceRanges, ...product } = record;
  const price = resolveRecordPrice(priceRanges, now);
  if (!price) {
    return null;
  }

  return {
    ...product,
    price,
    badgeKind: getProductBadge({ ...product, isReduced: price.isReduced }),
    dispatchDays: getDispatchDays(product),
  };
}

export function toCatalogProducts(
  records: readonly CatalogProductRecord[],
  now: Date,
): CatalogProduct[] {
  return records.flatMap((record) => toCatalogProduct(record, now) ?? []);
}
