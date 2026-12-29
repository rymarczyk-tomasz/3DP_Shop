import { describe, expect, it } from "vitest";
import { DiscountType, ProductAvailability } from "@/generated/prisma/enums";
import { calculateCart, type CartDiscountInput } from "@/lib/pricing/cart-totals";
import {
  evaluateDiscountCode,
  normalizeDiscountCode,
  type DiscountCandidateLine,
} from "@/lib/pricing/discount-codes";
import type { CartLineInput, CartPromotion, DiscountCodeRecord } from "@/lib/types/cart";

const now = new Date(Date.UTC(2026, 10, 15));
const day = (dayOfNovember: number) => new Date(Date.UTC(2026, 10, dayOfNovember));

const line = (productId: string, overrides: Partial<CartLineInput> = {}): CartLineInput => ({
  productId,
  categoryId: "category-a",
  slug: productId,
  name: `Product ${productId}`,
  image: null,
  quantity: 1,
  unitGross: 5000,
  regularUnitGross: 5000,
  isReduced: false,
  vatRate: 23,
  availability: ProductAvailability.READY,
  dispatchDays: 2,
  salesPaused: false,
  maxQuantityPerOrder: 10,
  ...overrides,
});

const sale = (productId: string, overrides: Partial<CartLineInput> = {}) =>
  line(productId, { unitGross: 4000, regularUnitGross: 5000, isReduced: true, ...overrides });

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

const withCode = (record: DiscountCodeRecord | null): CartDiscountInput => ({
  code: record?.code ?? "MISSING",
  record,
});

function calculate(
  lines: CartLineInput[],
  discount: CartDiscountInput | null = null,
  options: { threshold?: number | null; promotions?: CartPromotion[] } = {},
) {
  return calculateCart({
    lines,
    discount,
    freeShippingThresholdGross: options.threshold === undefined ? 20000 : options.threshold,
    now,
    promotions: options.promotions,
  });
}

describe("normalizeDiscountCode", () => {
  it("trims and upper-cases the code", () => {
    expect(normalizeDiscountCode("  witaj10 ")).toBe("WITAJ10");
  });
});

describe("evaluateDiscountCode", () => {
  const candidates: DiscountCandidateLine[] = [
    { productId: "a", categoryId: "category-a", amountGross: 6000, inPromotion: false },
    { productId: "b", categoryId: "category-b", amountGross: 4000, inPromotion: false },
  ];

  it.each([
    ["inactive", code({ active: false })],
    ["not_started", code({ startsAt: day(16) })],
    ["expired", code({ endsAt: day(15) })],
    ["expired", code({ endsAt: day(1) })],
    ["used_up", code({ maxUses: 5, usedCount: 5 })],
    ["below_minimum", code({ minCartGross: 10001 })],
    ["inactive", code({ scope: { productIds: "a" } })],
  ])("rejects a code as %s", (reason, record) => {
    expect(evaluateDiscountCode(record, candidates, now)).toEqual({ ok: false, reason });
  });

  it("accepts a code on the first and last moment of its window", () => {
    expect(evaluateDiscountCode(code({ startsAt: now }), candidates, now).ok).toBe(true);
    expect(evaluateDiscountCode(code({ endsAt: day(16) }), candidates, now).ok).toBe(true);
  });

  it("accepts a cart exactly at the minimum value", () => {
    expect(evaluateDiscountCode(code({ minCartGross: 10000 }), candidates, now).ok).toBe(true);
  });

  it("accepts a code below its usage limit", () => {
    expect(evaluateDiscountCode(code({ maxUses: 5, usedCount: 4 }), candidates, now).ok).toBe(true);
  });

  it("limits a code to the products or categories in its scope", () => {
    expect(
      evaluateDiscountCode(code({ scope: { categoryIds: ["category-b"] } }), candidates, now),
    ).toEqual({ ok: true, amountGross: 400, freeShipping: false, eligibleProductIds: ["b"] });
    expect(
      evaluateDiscountCode(
        code({ scope: { productIds: ["a"], categoryIds: ["category-b"] } }),
        candidates,
        now,
      ),
    ).toMatchObject({ ok: true, amountGross: 1000, eligibleProductIds: ["a", "b"] });
  });

  it("caps an amount code at the value of the eligible products", () => {
    expect(
      evaluateDiscountCode(code({ type: DiscountType.AMOUNT, value: 50000 }), candidates, now),
    ).toMatchObject({ ok: true, amountGross: 10000 });
  });

  it("caps a percent code at 100 percent", () => {
    expect(evaluateDiscountCode(code({ value: 150 }), candidates, now)).toMatchObject({
      amountGross: 10000,
    });
  });
});

describe("calculateCart", () => {
  it("returns an empty cart that blocks checkout", () => {
    const totals = calculate([]);
    expect(totals).toMatchObject({
      lines: [],
      itemCount: 0,
      itemsGross: 0,
      totalGross: 0,
      dispatchDays: null,
      checkoutBlockers: ["empty"],
      freeShipping: { thresholdGross: 20000, missingGross: 20000, qualifies: false },
    });
  });

  it("sums the lines and units", () => {
    const totals = calculate([line("a", { quantity: 3 }), line("b", { unitGross: 1999 })]);
    expect(totals).toMatchObject({ itemCount: 4, itemsGross: 16999, totalGross: 16999 });
    expect(totals.checkoutBlockers).toEqual([]);
  });

  it("applies a percent code with half-up rounding", () => {
    // 10% of 19,95 zł is 1,995 zł, which rounds up to 2,00 zł.
    const totals = calculate([line("a", { unitGross: 1995 })], withCode(code()));
    expect(totals).toMatchObject({ codeDiscountGross: 200, totalGross: 1795 });
    expect(totals.discount).toEqual({
      status: "applied",
      code: "TEST10",
      type: DiscountType.PERCENT,
      amountGross: 200,
    });
  });

  it("rounds 10 percent of 19,94 zł down, because 1,994 zł is below half a grosz", () => {
    const totals = calculate([line("a", { unitGross: 1994 })], withCode(code()));
    expect(totals.codeDiscountGross).toBe(199);
  });

  it("splits the code discount across the lines so the parts add up", () => {
    const totals = calculate(
      [
        line("a", { unitGross: 3333 }),
        line("b", { unitGross: 3333 }),
        line("c", { unitGross: 3334 }),
      ],
      withCode(code({ type: DiscountType.AMOUNT, value: 1000 })),
    );
    const shares = totals.lines.map((item) => item.codeDiscountGross);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(totals.lines.map((item) => item.lineTotalGross).reduce((a, b) => a + b, 0)).toBe(
      totals.totalGross,
    );
  });

  it("skips products on sale when applying a code", () => {
    const totals = calculate([sale("a"), line("b")], withCode(code()));
    expect(totals.lines.map((item) => [item.productId, item.codeDiscountGross])).toEqual([
      ["a", 0],
      ["b", 500],
    ]);
    expect(totals.lines[0]).toMatchObject({ inPromotion: true });
  });

  it("rejects a code when the whole cart is on sale", () => {
    const totals = calculate([sale("a"), sale("b")], withCode(code()));
    expect(totals.discount).toEqual({
      status: "rejected",
      code: "TEST10",
      reason: "no_eligible_items",
      minCartGross: null,
    });
    expect(totals.totalGross).toBe(8000);
  });

  it("still gives free shipping by code when the whole cart is on sale", () => {
    const totals = calculate(
      [sale("a")],
      withCode(code({ code: "DOSTAWA0", type: DiscountType.FREE_SHIPPING, value: 0 })),
    );
    expect(totals).toMatchObject({ freeShippingByCode: true, discountGross: 0 });
    expect(totals.discount).toMatchObject({ status: "applied", amountGross: 0 });
  });

  it("rejects a code that no longer exists", () => {
    expect(calculate([line("a")], withCode(null)).discount).toEqual({
      status: "rejected",
      code: "MISSING",
      reason: "unknown",
      minCartGross: null,
    });
  });

  it("reports the minimum value of a code below it", () => {
    const totals = calculate([line("a")], withCode(code({ minCartGross: 10000 })));
    expect(totals.discount).toMatchObject({ reason: "below_minimum", minCartGross: 10000 });
  });

  it("compares the minimum value with prices before the code", () => {
    // 100 zł exactly meets a 100 zł minimum, although the code then takes 10 zł off.
    const totals = calculate(
      [line("a", { unitGross: 10000 })],
      withCode(code({ minCartGross: 10000 })),
    );
    expect(totals.discount).toMatchObject({ status: "applied" });
    expect(totals.totalGross).toBe(9000);
  });

  describe("free shipping threshold", () => {
    it("counts the threshold after the discount", () => {
      // 200 zł of products reaches the threshold, but 10% off leaves 180 zł.
      const totals = calculate([line("a", { unitGross: 20000 })], withCode(code()));
      expect(totals.freeShipping).toEqual({
        thresholdGross: 20000,
        missingGross: 2000,
        qualifies: false,
      });
    });

    it("qualifies exactly at the threshold", () => {
      expect(calculate([line("a", { unitGross: 20000 })]).freeShipping).toEqual({
        thresholdGross: 20000,
        missingGross: 0,
        qualifies: true,
      });
    });

    it("has no progress when the shop has no threshold", () => {
      expect(calculate([line("a")], null, { threshold: null }).freeShipping).toBeNull();
    });
  });

  it("uses the longest dispatch time of products that can be bought", () => {
    const totals = calculate([
      line("a"),
      line("b", { availability: ProductAvailability.MADE_TO_ORDER, dispatchDays: 7 }),
      line("c", { dispatchDays: 14, salesPaused: true }),
    ]);
    expect(totals.dispatchDays).toBe(7);
  });

  it("blocks checkout for a paused product and a quantity over the limit", () => {
    const totals = calculate([
      line("a", { salesPaused: true }),
      line("b", { quantity: 11, maxQuantityPerOrder: 10 }),
    ]);
    expect(totals.checkoutBlockers).toEqual(["sales_paused", "over_limit"]);
    expect(totals.lines.map((item) => item.overLimit)).toEqual([false, true]);
  });

  describe("cart promotions", () => {
    const halfOffB: CartPromotion = {
      id: "half-off-b",
      name: "Half off b",
      apply: (lines) =>
        lines
          .filter((item) => item.productId === "b")
          .map((item) => ({ productId: item.productId, discountGross: item.lineGross / 2 })),
    };

    it("applies a promotion and keeps the code off the promoted line", () => {
      const totals = calculate([line("a"), line("b")], withCode(code()), {
        promotions: [halfOffB],
      });
      expect(
        totals.lines.map((item) => [item.promotionDiscountGross, item.codeDiscountGross]),
      ).toEqual([
        [0, 500],
        [2500, 0],
      ]);
      expect(totals).toMatchObject({
        promotionDiscountGross: 2500,
        codeDiscountGross: 500,
        discountGross: 3000,
        totalGross: 7000,
      });
    });

    it("never takes a line below zero", () => {
      const everything: CartPromotion = {
        id: "everything",
        name: "Everything",
        apply: (lines) =>
          lines.map((item) => ({ productId: item.productId, discountGross: 999_999 })),
      };
      const totals = calculate([line("a")], null, { promotions: [everything, everything] });
      expect(totals.totalGross).toBe(0);
    });
  });
});
