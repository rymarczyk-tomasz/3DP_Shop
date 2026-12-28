import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { resolvePrice } from "@/lib/pricing/effective-price";
import { findLowestBeforeReduction } from "@/lib/pricing/omnibus";
import { planTimelineRebuild } from "@/lib/pricing/price-timeline";
import type { ResolvedPrice, StoredPriceRange } from "@/lib/types/pricing";

export async function rebuildPriceTimeline(productId: string, now = new Date()): Promise<void> {
  await db.$transaction((tx) => rebuildPriceTimelineIn(tx, productId, now));
}

// Inside the transaction that changes the price, so the price and its history land together.
export async function rebuildPriceTimelineIn(
  tx: Prisma.TransactionClient,
  productId: string,
  now: Date,
): Promise<void> {
  // Concurrent rebuilds of one product would otherwise leave overlapping ranges.
  await tx.$queryRaw`SELECT 1 FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;

  const product = await tx.product.findUniqueOrThrow({ where: { id: productId } });
  const existing = await tx.priceHistory.findMany({ where: { productId } });
  const plan = planTimelineRebuild(existing, product, now);

  await tx.priceHistory.deleteMany({ where: { id: { in: plan.deleteIds } } });
  if (plan.setValidTo) {
    await tx.priceHistory.update({
      where: { id: plan.setValidTo.id },
      data: { validTo: plan.setValidTo.validTo },
    });
  }
  await tx.priceHistory.createMany({
    data: plan.create.map((range) => ({ ...range, productId })),
  });
}

export async function getPriceRanges(
  productIds: readonly string[],
  until: Date,
): Promise<Map<string, StoredPriceRange[]>> {
  const rows = await db.priceHistory.findMany({
    where: { productId: { in: [...productIds] }, validFrom: { lte: until } },
  });

  const rangesByProduct = new Map<string, StoredPriceRange[]>();
  for (const row of rows) {
    rangesByProduct.set(row.productId, [...(rangesByProduct.get(row.productId) ?? []), row]);
  }
  return rangesByProduct;
}

export async function getEffectivePrices(
  productIds: readonly string[],
  now = new Date(),
): Promise<Map<string, ResolvedPrice>> {
  const rangesByProduct = await getPriceRanges(productIds, now);

  const prices = new Map<string, ResolvedPrice>();
  for (const [productId, ranges] of rangesByProduct) {
    const price = resolvePrice(ranges, now);
    if (price) {
      prices.set(productId, price);
    }
  }
  return prices;
}

export async function getEffectivePrice(
  productId: string,
  now = new Date(),
): Promise<ResolvedPrice> {
  const price = (await getEffectivePrices([productId], now)).get(productId);
  if (!price) {
    throw new Error(`Product ${productId} has no price range at ${now.toISOString()}`);
  }
  return price;
}

export async function lowestPrice30d(
  productId: string,
  reductionStart: Date,
): Promise<number | null> {
  const ranges = (await getPriceRanges([productId], reductionStart)).get(productId) ?? [];
  return findLowestBeforeReduction(ranges, reductionStart);
}
