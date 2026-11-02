import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  getEffectivePrice,
  getEffectivePrices,
  lowestPrice30d,
  rebuildPriceTimeline,
} from "@/lib/pricing/price-store";

const slug = "pricing-test";
const day = (dayOfNovember: number) => new Date(Date.UTC(2026, 10, dayOfNovember));

let productId: string;

async function removeFixtures() {
  await db.priceHistory.deleteMany({ where: { product: { slug } } });
  await db.product.deleteMany({ where: { slug } });
  await db.category.deleteMany({ where: { slug } });
}

function readTimeline() {
  return db.priceHistory.findMany({
    where: { productId },
    orderBy: { validFrom: "asc" },
    select: { effectiveGross: true, source: true, validFrom: true, validTo: true },
  });
}

beforeEach(async () => {
  await removeFixtures();
  const category = await db.category.create({ data: { slug, name: "Pricing test" } });
  const product = await db.product.create({
    data: {
      slug,
      sku: "TEST-PRICING",
      name: "Pricing test",
      description: "Pricing test",
      priceGross: 10000,
      categoryId: category.id,
    },
  });
  productId = product.id;
  await rebuildPriceTimeline(productId, day(1));
});

afterAll(removeFixtures);

describe("rebuildPriceTimeline", () => {
  it("writes the starting range of a new product", async () => {
    expect(await readTimeline()).toEqual([
      { effectiveGross: 10000, source: "BASE", validFrom: day(1), validTo: null },
    ]);
  });

  it("gives a planned sale its real dates, not the date of the edit", async () => {
    await db.product.update({
      where: { id: productId },
      data: { salePriceGross: 8000, saleStartsAt: day(20), saleEndsAt: day(25) },
    });

    await rebuildPriceTimeline(productId, day(5));

    expect(await readTimeline()).toEqual([
      { effectiveGross: 10000, source: "BASE", validFrom: day(1), validTo: day(20) },
      { effectiveGross: 8000, source: "PRODUCT_SALE", validFrom: day(20), validTo: day(25) },
      { effectiveGross: 10000, source: "BASE", validFrom: day(25), validTo: null },
    ]);
  });

  it("gives the same timeline when repeated", async () => {
    await db.product.update({
      where: { id: productId },
      data: { salePriceGross: 8000, saleStartsAt: day(20), saleEndsAt: day(25) },
    });

    await rebuildPriceTimeline(productId, day(5));
    const first = await readTimeline();
    await rebuildPriceTimeline(productId, day(6));

    expect(await readTimeline()).toEqual(first);
  });

  it("removes the planned sale when the sale is cancelled", async () => {
    await db.product.update({
      where: { id: productId },
      data: { salePriceGross: 8000, saleStartsAt: day(20), saleEndsAt: day(25) },
    });
    await rebuildPriceTimeline(productId, day(5));
    await db.product.update({
      where: { id: productId },
      data: { salePriceGross: null, saleStartsAt: null, saleEndsAt: null },
    });

    await rebuildPriceTimeline(productId, day(6));

    expect(await readTimeline()).toEqual([
      { effectiveGross: 10000, source: "BASE", validFrom: day(1), validTo: null },
    ]);
  });

  it("leaves no overlapping ranges after concurrent rebuilds", async () => {
    await db.product.update({
      where: { id: productId },
      data: { priceGross: 9000 },
    });

    await Promise.all([
      rebuildPriceTimeline(productId, day(5)),
      rebuildPriceTimeline(productId, day(5)),
    ]);

    const timeline = await readTimeline();
    expect(timeline.map((range) => range.validFrom)).toEqual([day(1), day(5)]);
    expect(timeline[0]?.validTo).toEqual(day(5));
  });
});

describe("price lookups", () => {
  beforeEach(async () => {
    await db.product.update({
      where: { id: productId },
      data: { salePriceGross: 8000, saleStartsAt: day(20), saleEndsAt: day(25) },
    });
    await rebuildPriceTimeline(productId, day(5));
  });

  it("returns the regular price before the sale", async () => {
    expect(await getEffectivePrice(productId, day(10))).toMatchObject({
      gross: 10000,
      isReduced: false,
    });
  });

  it("returns the sale price with its Omnibus reference during the sale", async () => {
    expect(await getEffectivePrice(productId, day(22))).toEqual({
      gross: 8000,
      regularGross: 10000,
      isReduced: true,
      lowestPrice30dGross: 10000,
      reducedUntil: day(25),
    });
  });

  it("returns prices for several products at once", async () => {
    const prices = await getEffectivePrices([productId, "missing"], day(22));

    expect(prices.get(productId)?.gross).toBe(8000);
    expect(prices.has("missing")).toBe(false);
  });

  it("rejects a product without a price range at that time", async () => {
    await expect(getEffectivePrice(productId, new Date(0))).rejects.toThrow(/no price range/);
  });

  it("previews the Omnibus reference for a planned reduction", async () => {
    expect(await lowestPrice30d(productId, day(20))).toBe(10000);
  });
});
