import { describe, expect, it } from "vitest";
import { DiscountType, ProductAvailability } from "@/generated/prisma/enums";
import { bundlePromotions, readBundles, type Bundle } from "@/lib/pricing/bundles";
import { calculateCart } from "@/lib/pricing/cart-totals";
import type { CartLineInput, DiscountCodeRecord } from "@/lib/types/cart";

const now = new Date("2026-12-28T12:00:00Z");

const line = (
  productId: string,
  categoryId: string,
  unitGross: number,
  quantity = 1,
  overrides: Partial<CartLineInput> = {},
): CartLineInput => ({
  productId,
  categoryId,
  slug: productId,
  name: productId,
  image: null,
  quantity,
  unitGross,
  regularUnitGross: unitGross,
  isReduced: false,
  vatRate: 23,
  availability: ProductAvailability.READY,
  dispatchDays: 2,
  salesPaused: false,
  maxQuantityPerOrder: 100,
  ...overrides,
});

const product = (id: string) => ({ kind: "product", id }) as const;
const category = (id: string) => ({ kind: "category", id }) as const;
const bundle = (
  percent: number,
  parts: Bundle["parts"],
  overrides: Partial<Bundle> = {},
): Bundle => ({ id: "bundle", name: "Zestaw", percent, parts, ...overrides });

const calculate = (
  lines: CartLineInput[],
  bundles: Bundle[],
  { record, threshold = null }: { record?: DiscountCodeRecord; threshold?: number | null } = {},
) =>
  calculateCart({
    lines,
    discount: record ? { code: record.code, record } : null,
    freeShippingThresholdGross: threshold,
    now,
    promotions: bundlePromotions(bundles),
  });

const discounts = (totals: ReturnType<typeof calculate>) =>
  Object.fromEntries(
    totals.lines.map(({ productId, promotionDiscountGross }) => [
      productId,
      promotionDiscountGross,
    ]),
  );

const code = (overrides: Partial<DiscountCodeRecord> = {}): DiscountCodeRecord => ({
  code: "TEST10",
  type: DiscountType.PERCENT,
  value: 10,
  minCartGross: null,
  maxUses: null,
  usedCount: 0,
  startsAt: null,
  endsAt: null,
  active: true,
  scope: null,
  ...overrides,
});

const pair = bundle(10, [product("a"), product("b")]);

describe("a bundle in the cart", () => {
  it("needs one unit of every part", () => {
    expect(calculate([line("a", "x", 5000, 5)], [pair]).promotions).toEqual([]);
    const totals = calculate([line("a", "x", 5000), line("b", "x", 3000)], [pair]);
    expect(totals.promotions).toEqual([{ id: "bundle", name: "Zestaw", amountGross: 800 }]);
    expect(discounts(totals)).toEqual({ a: 500, b: 300 });
    expect(totals.totalGross).toBe(7200);
  });

  it("covers as many complete sets as there are, and only their units", () => {
    const totals = calculate([line("a", "x", 5000, 3), line("b", "x", 3000, 2)], [pair]);
    // Two sets of 80 zł; the third unit of "a" costs what it always does.
    expect(discounts(totals)).toEqual({ a: 1000, b: 600 });
    expect(totals.totalGross).toBe(21_000 - 1600);
  });

  it("rounds once, half up, and gives the grosz to one line", () => {
    // 15% of 33.33 + 0.01 + 19.99 = 53.33 zł is 7.9995 zł.
    const lines = [line("a", "x", 3333), line("b", "x", 1), line("c", "x", 1999)];
    const totals = calculate(lines, [bundle(15, [product("a"), product("b"), product("c")])]);
    expect(totals.promotionDiscountGross).toBe(800);
    expect(Object.values(discounts(totals)).reduce((sum, share) => sum + share, 0)).toBe(800);
    for (const { lineTotalGross, lineGross, lineDiscountGross } of totals.lines) {
      expect(lineTotalGross).toBe(lineGross - lineDiscountGross);
      expect(lineTotalGross).toBeGreaterThanOrEqual(0);
    }
    // Exactly half a grosz goes up: 5% of 0.10 zł.
    expect(
      calculate([line("a", "x", 5), line("b", "x", 5)], [bundle(5, [product("a"), product("b")])])
        .promotionDiscountGross,
    ).toBe(1);
  });

  it("adds up for any amounts, percents and quantities", () => {
    for (let round = 1; round <= 400; round += 1) {
      const amount = (step: number) => ((round * step) % 9973) + 1;
      const lines = [
        line("a", "x", amount(37), (round % 5) + 1),
        line("b", "x", amount(101), (round % 3) + 1),
        line("c", "y", amount(7), (round % 4) + 1),
        line("d", "y", amount(53), (round % 2) + 1),
      ];
      const totals = calculate(
        lines,
        [
          bundle((round % 90) + 1, [category("x"), category("y")], { id: "first" }),
          bundle(((round * 7) % 90) + 1, [product("a"), category("y")], { id: "second" }),
        ],
        { record: code({ value: (round % 100) + 1 }) },
      );
      const sum = (pick: (item: (typeof totals.lines)[number]) => number) =>
        totals.lines.reduce((result, item) => result + pick(item), 0);
      expect(sum((item) => item.lineTotalGross)).toBe(totals.totalGross);
      expect(sum((item) => item.lineDiscountGross)).toBe(totals.discountGross);
      expect(totals.promotions.reduce((all, { amountGross }) => all + amountGross, 0)).toBe(
        totals.promotionDiscountGross,
      );
      expect(totals.itemsGross - totals.discountGross).toBe(totals.totalGross);
      for (const { lineTotalGross, promotionDiscountGross, codeDiscountGross } of totals.lines) {
        expect(lineTotalGross).toBeGreaterThanOrEqual(0);
        // Never two promotions on one line.
        expect(Math.min(promotionDiscountGross, codeDiscountGross)).toBe(0);
      }
    }
  });

  it("takes the dearest products of a category", () => {
    const totals = calculate(
      [line("cheap", "y", 1000, 2), line("dear", "y", 9000), line("a", "x", 5000, 2)],
      [bundle(10, [product("a"), category("y")])],
    );
    expect(discounts(totals)).toEqual({ a: 1000, dear: 900, cheap: 100 });
  });

  it("does not count one unit for two parts", () => {
    const own = bundle(10, [product("a"), category("x")]);
    expect(calculate([line("a", "x", 5000)], [own]).promotions).toEqual([]);
    expect(discounts(calculate([line("a", "x", 5000, 2)], [own]))).toEqual({ a: 1000 });
    expect(discounts(calculate([line("a", "x", 5000, 3)], [own]))).toEqual({ a: 1000 });
    expect(discounts(calculate([line("a", "x", 5000, 3), line("b", "x", 2000)], [own]))).toEqual({
      a: 1500,
      b: 200,
    });
  });

  it("leaves out reduced products and those not for sale", () => {
    for (const overrides of [{ isReduced: true }, { salesPaused: true }]) {
      const lines = [line("a", "x", 5000, 1, overrides), line("b", "x", 3000)];
      expect(calculate(lines, [pair]).promotions).toEqual([]);
    }
  });

  it("gives a unit to one bundle, the one with the higher percent", () => {
    const better = bundle(20, [product("a"), product("c")], { id: "better", name: "Lepszy" });
    const lines = [line("a", "x", 5000), line("b", "x", 3000), line("c", "x", 1000)];
    for (const bundles of [
      [pair, better],
      [better, pair],
    ]) {
      expect(calculate(lines, bundles).promotions).toEqual([
        { id: "better", name: "Lepszy", amountGross: 1200 },
      ]);
    }
    // A second unit of "a" completes the other one too.
    const [, ...rest] = lines;
    expect(calculate([line("a", "x", 5000, 2), ...rest], [pair, better]).promotions).toEqual([
      { id: "better", name: "Lepszy", amountGross: 1200 },
      { id: "bundle", name: "Zestaw", amountGross: 800 },
    ]);
  });

  it("does not let a code lower a line of the bundle, and counts the threshold after both", () => {
    const lines = [line("a", "x", 5000, 2), line("b", "x", 3000), line("c", "x", 1000)];
    const totals = calculate(lines, [pair], { record: code(), threshold: 13_101 });
    // The code takes 10% of "c" only: the whole line of "a" is in a promotion.
    expect(totals).toMatchObject({
      promotionDiscountGross: 800,
      codeDiscountGross: 100,
      totalGross: 13_100,
      freeShipping: { missingGross: 1, qualifies: false },
    });
  });

  it("keeps a code off a part of the bundle that is too cheap to get a grosz", () => {
    const totals = calculate([line("a", "x", 1), line("b", "x", 999)], [pair], {
      record: code({ type: DiscountType.AMOUNT, value: 500 }),
    });
    expect(discounts(totals)).toEqual({ a: 0, b: 100 });
    expect(totals.codeDiscountGross).toBe(0);
    // A set that gets nothing at all takes no units, so a code may still work.
    const worthless = calculate([line("a", "x", 1), line("b", "x", 1)], [pair], {
      record: code({ value: 100 }),
    });
    expect(worthless).toMatchObject({ promotions: [], codeDiscountGross: 2 });
  });

  it("compares the minimum of a code with the cart after the bundle", () => {
    const lines = [line("a", "x", 5000), line("b", "x", 3000), line("c", "x", 1000)];
    const applied = (minCartGross: number) =>
      calculate(lines, [pair], { record: code({ minCartGross }) }).discount?.status;
    expect(applied(8200)).toBe("applied");
    expect(applied(8201)).toBe("rejected");
  });

  it("combines with free shipping by a code", () => {
    const totals = calculate([line("a", "x", 5000), line("b", "x", 3000)], [pair], {
      record: code({ type: DiscountType.FREE_SHIPPING, value: 0 }),
    });
    expect(totals).toMatchObject({ freeShippingByCode: true, totalGross: 7200 });
  });
});

describe("readBundles", () => {
  it("skips a bundle whose settings cannot be read", () => {
    const parts = [product("a"), product("b")];
    const stored = (config: unknown) => ({ id: "bundle", name: "Zestaw", config });
    expect(readBundles([stored({ percent: 10, parts })])).toEqual([bundle(10, parts)]);
    for (const config of [
      null,
      {},
      { percent: 100, parts },
      { percent: 10, parts: [parts[0]] },
      { percent: 10, parts: [parts[0], parts[0]] },
    ]) {
      expect(readBundles([stored(config)])).toEqual([]);
    }
  });
});
