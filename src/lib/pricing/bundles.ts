import { percentOfGrosze, sumGrosze } from "@/lib/money";
import { allocateDiscount } from "@/lib/pricing/allocate-discount";
import { bundleConfigSchema, type BundlePart } from "@/lib/pricing/promotion-config";
import type { CartPromotion, PromotableLine } from "@/lib/types/cart";

// The BUNDLE promotion: a percent off a set of products (docs/ARCHITECTURE.md, section 4).

export type Bundle = { id: string; name: string; percent: number; parts: BundlePart[] };

type StoredBundle = { id: string; name: string; config: unknown };

export function readBundles(rows: readonly StoredBundle[]): Bundle[] {
  return rows.flatMap(({ id, name, config }) => {
    const parsed = bundleConfigSchema.safeParse(config);
    return parsed.success ? [{ id, name, ...parsed.data }] : [];
  });
}

// Units that may still complete a set. Promotions do not add up, so a reduced product and a unit
// of another set are out, and so is a product the customer has to remove before the checkout.
const freeUnits = (line: PromotableLine) =>
  line.isReduced || line.salesPaused ? 0 : line.quantity - line.unitsInPromotion;

// The units of as many complete sets as the cart holds, by product.
function unitsInSets(
  lines: readonly PromotableLine[],
  parts: readonly BundlePart[],
): Map<string, number> {
  const free = new Map(lines.map((line) => [line.productId, freeUnits(line)]));
  const productIds = parts.filter(({ kind }) => kind === "product").map(({ id }) => id);
  const categoryIds = parts.filter(({ kind }) => kind === "category").map(({ id }) => id);

  const sets = Math.min(
    ...productIds.map((id) => free.get(id) ?? 0),
    ...categoryIds.map((categoryId) => {
      const inCategory = lines.filter((line) => line.categoryId === categoryId);
      const units = inCategory.reduce((sum, { productId }) => sum + (free.get(productId) ?? 0), 0);
      // Every set also takes the products of this category that are parts themselves.
      const named = inCategory.filter(({ productId }) => productIds.includes(productId)).length;
      return Math.floor(units / (1 + named));
    }),
  );

  const taken = new Map<string, number>();
  if (sets <= 0) return taken;
  for (const id of productIds) taken.set(id, sets);
  for (const categoryId of categoryIds) {
    let missing = sets;
    // The dearest first, in favour of the customer.
    const candidates = lines
      .filter((line) => line.categoryId === categoryId)
      .sort((a, b) => b.unitGross - a.unitGross || (a.productId < b.productId ? -1 : 1));
    for (const { productId } of candidates) {
      const already = taken.get(productId) ?? 0;
      const units = Math.min((free.get(productId) ?? 0) - already, missing);
      if (units <= 0) continue;
      taken.set(productId, already + units);
      missing -= units;
    }
  }
  return taken;
}

// The higher percent goes first and takes its units; a unit is never in two sets. The id settles
// a tie, so the same cart always costs the same.
export function bundlePromotions(bundles: readonly Bundle[]): CartPromotion[] {
  return [...bundles]
    .sort((a, b) => b.percent - a.percent || (a.id < b.id ? -1 : 1))
    .map(({ id, name, percent, parts }) => ({
      id,
      name,
      apply: (lines) => {
        const units = unitsInSets(lines, parts);
        const weights = lines
          .filter(({ productId }) => units.has(productId))
          .map(({ productId, unitGross }) => ({
            id: productId,
            amountGross: unitGross * (units.get(productId) ?? 0),
          }));
        // Rounded once, from the sum of all the sets.
        const base = sumGrosze(weights.map(({ amountGross }) => amountGross));
        const discount = percentOfGrosze(base, percent);
        // A set worth a few groszy that gets nothing takes no units either.
        if (discount === 0) return [];
        const shares = allocateDiscount(discount, weights);
        return [...shares].map(([productId, discountGross]) => ({
          productId,
          discountGross,
          units: units.get(productId) ?? 0,
        }));
      },
    }));
}
