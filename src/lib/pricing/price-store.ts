import type { Prisma } from "@/generated/prisma/client";
import { PromotionKind } from "@/generated/prisma/enums";
import { db, type DbClient } from "@/lib/db";
import { resolvePrice } from "@/lib/pricing/effective-price";
import { findLowestBeforeReduction } from "@/lib/pricing/omnibus";
import { planTimelineRebuild } from "@/lib/pricing/price-timeline";
import { readScheduledSales, salesOfProduct } from "@/lib/pricing/scheduled-sales";
import type { ResolvedPrice, ScheduledSale, StoredPriceRange } from "@/lib/types/pricing";

type Tx = Prisma.TransactionClient;

// A price depends on the product and on the scheduled sales, which are saved separately. Whoever
// changes a product or its category holds this lock shared, and whoever changes a promotion holds
// it alone, so neither works out a price from what the other is just changing. Taken before any
// row lock.
export async function lockPromotionsForPricing(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended('promotions', 0))`;
}

export async function lockPromotionsForChange(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('promotions', 0))`;
}

// Those that are switched on, planned and finished ones included.
export async function fetchScheduledSales(client: DbClient = db): Promise<ScheduledSale[]> {
  const rows = await client.autoPromotion.findMany({
    where: { kind: PromotionKind.SCHEDULED_SALE, active: true },
    select: { id: true, name: true, config: true, startsAt: true, endsAt: true },
  });
  return readScheduledSales(rows);
}

export async function rebuildPriceTimeline(productId: string, now?: Date): Promise<void> {
  await db.$transaction(async (tx) => {
    await lockPromotionsForPricing(tx);
    await rebuildPriceTimelineIn(tx, productId, now);
  });
}

// Inside the transaction that changes the price, so the price and its history land together. The
// transaction holds one of the promotion locks above.
export async function rebuildPriceTimelineIn(tx: Tx, productId: string, now?: Date): Promise<void> {
  // Concurrent rebuilds of one product would otherwise leave overlapping ranges.
  await tx.$queryRaw`SELECT 1 FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
  await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { id: true } });
  await rebuildLockedTimelines(tx, [productId], now ?? new Date());
}

// The same for many products at once, in a few queries however many there are. The caller holds the
// lock on every row.
export async function rebuildLockedTimelines(
  tx: Tx,
  productIds: readonly string[],
  now: Date,
): Promise<void> {
  const ids = [...productIds];
  const products = await tx.product.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      categoryId: true,
      priceGross: true,
      salePriceGross: true,
      saleStartsAt: true,
      saleEndsAt: true,
    },
  });
  const history = await tx.priceHistory.findMany({ where: { productId: { in: ids } } });
  const sales = await fetchScheduledSales(tx);
  const existing = Map.groupBy(history, ({ productId }) => productId);
  const plans = products.map(({ id: productId, ...product }) => ({
    productId,
    ...planTimelineRebuild(
      existing.get(productId) ?? [],
      product,
      now,
      salesOfProduct(sales, { productId, categoryId: product.categoryId }),
    ),
  }));

  await tx.priceHistory.deleteMany({
    where: { id: { in: plans.flatMap(({ deleteIds }) => deleteIds) } },
  });
  const ends = plans.flatMap(({ setValidTo }) => setValidTo ?? []);
  for (const [validTo, ranges] of Map.groupBy(ends, ({ validTo }) => validTo?.getTime() ?? null)) {
    await tx.priceHistory.updateMany({
      where: { id: { in: ranges.map(({ id }) => id) } },
      data: { validTo: validTo === null ? null : new Date(validTo) },
    });
  }
  await tx.priceHistory.createMany({
    data: plans.flatMap(({ productId, create }) =>
      create.map((range) => ({ ...range, productId })),
    ),
  });
}

export async function getPriceRanges(
  productIds: readonly string[],
  until: Date,
  client: DbClient = db,
): Promise<Map<string, StoredPriceRange[]>> {
  const rows = await client.priceHistory.findMany({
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
  client: DbClient = db,
): Promise<Map<string, ResolvedPrice>> {
  const rangesByProduct = await getPriceRanges(productIds, now, client);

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
