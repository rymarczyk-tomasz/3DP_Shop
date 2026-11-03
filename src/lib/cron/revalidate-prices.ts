import { z } from "zod";
import { db } from "@/lib/db";

export const revalidatePricesStateKey = "cron.revalidatePrices.lastRunAt";

// Covers a missed run or two without reaching far into the past on the first run.
const firstRunLookbackMs = 15 * 60 * 1000;
const maxLookbackMs = 24 * 60 * 60 * 1000;

const lastRunSchema = z.iso.datetime().transform((value) => new Date(value));

export type PriceBoundaryProduct = { id: string; slug: string };

// Products whose price range started or ended since the last run: a sale began or finished, so
// the cached HTML shows a stale price (docs/ARCHITECTURE.md, section 8).
export async function findProductsAtPriceBoundary(
  now: Date,
): Promise<{ since: Date; products: PriceBoundaryProduct[] }> {
  const setting = await db.storeSetting.findUnique({ where: { key: revalidatePricesStateKey } });
  const lastRun = lastRunSchema.safeParse(setting?.value);
  const earliest = new Date(now.getTime() - maxLookbackMs);
  const since = lastRun.success
    ? new Date(Math.max(lastRun.data.getTime(), earliest.getTime()))
    : new Date(now.getTime() - firstRunLookbackMs);

  const window = { gt: since, lte: now };
  const ranges = await db.priceHistory.findMany({
    where: { OR: [{ validFrom: window }, { validTo: window }] },
    distinct: ["productId"],
    select: { product: { select: { id: true, slug: true } } },
  });
  return { since, products: ranges.map((range) => range.product) };
}

export async function saveRevalidatePricesRun(now: Date): Promise<void> {
  const value = now.toISOString();
  await db.storeSetting.upsert({
    where: { key: revalidatePricesStateKey },
    create: { key: revalidatePricesStateKey, value },
    update: { value },
  });
}
