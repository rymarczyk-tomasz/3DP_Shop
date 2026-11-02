import { describe, expect, it } from "vitest";
import { PriceSource } from "@/generated/prisma/enums";
import { resolvePrice } from "@/lib/pricing/effective-price";
import { findLowestBeforeReduction, findReductionStart } from "@/lib/pricing/omnibus";
import { buildFutureRanges, findRangeAt, planTimelineRebuild } from "@/lib/pricing/price-timeline";
import type { PriceRange, ProductPricing, StoredPriceRange } from "@/lib/types/pricing";

const day = (dayOfNovember: number) => new Date(Date.UTC(2026, 10, dayOfNovember));
const daysBefore = (date: Date, days: number) =>
  new Date(date.getTime() - days * 24 * 60 * 60 * 1000);

const now = day(15);

const product = (overrides: Partial<ProductPricing> = {}): ProductPricing => ({
  priceGross: 10000,
  salePriceGross: null,
  saleStartsAt: null,
  saleEndsAt: null,
  ...overrides,
});

const range = (
  effectiveGross: number,
  validFrom: Date,
  validTo: Date | null,
  overrides: Partial<PriceRange> = {},
): PriceRange => ({
  effectiveGross,
  regularGross: 10000,
  source: effectiveGross < 10000 ? PriceSource.PRODUCT_SALE : PriceSource.BASE,
  promotionId: null,
  validFrom,
  validTo,
  ...overrides,
});

const stored = (id: string, value: PriceRange): StoredPriceRange => ({ id, ...value });

describe("findRangeAt", () => {
  const ranges = [range(10000, day(1), day(10)), range(8000, day(10), null)];

  it("treats validFrom as inclusive and validTo as exclusive", () => {
    expect(findRangeAt(ranges, day(10))?.effectiveGross).toBe(8000);
    expect(findRangeAt(ranges, new Date(day(10).getTime() - 1))?.effectiveGross).toBe(10000);
  });

  it("returns null before the first range", () => {
    expect(findRangeAt(ranges, daysBefore(day(1), 1))).toBeNull();
  });
});

describe("buildFutureRanges", () => {
  it("returns one open base range without a sale", () => {
    expect(buildFutureRanges(product(), now)).toEqual([range(10000, now, null)]);
  });

  it("builds base, sale and base for a planned sale", () => {
    const ranges = buildFutureRanges(
      product({ salePriceGross: 8000, saleStartsAt: day(20), saleEndsAt: day(25) }),
      now,
    );

    expect(ranges).toEqual([
      range(10000, now, day(20)),
      range(8000, day(20), day(25)),
      range(10000, day(25), null),
    ]);
  });

  it("starts a running sale at now, so the past is not rewritten", () => {
    const ranges = buildFutureRanges(
      product({ salePriceGross: 8000, saleStartsAt: day(1), saleEndsAt: day(25) }),
      now,
    );

    expect(ranges).toEqual([range(8000, now, day(25)), range(10000, day(25), null)]);
  });

  it("keeps a sale without an end date open", () => {
    expect(buildFutureRanges(product({ salePriceGross: 8000 }), now)).toEqual([
      range(8000, now, null),
    ]);
  });

  it.each([
    ["has ended", { salePriceGross: 8000, saleEndsAt: day(10) }],
    ["ends exactly now", { salePriceGross: 8000, saleEndsAt: now }],
    ["is not a reduction", { salePriceGross: 10000 }],
    ["ends before it starts", { salePriceGross: 8000, saleStartsAt: day(25), saleEndsAt: day(20) }],
  ])("ignores a sale that %s", (_, sale) => {
    expect(buildFutureRanges(product(sale), now)).toEqual([range(10000, now, null)]);
  });
});

describe("planTimelineRebuild", () => {
  const sale = { salePriceGross: 8000, saleStartsAt: day(20), saleEndsAt: day(25) };

  it("creates the whole timeline when there is no history", () => {
    const plan = planTimelineRebuild([], product(), now);

    expect(plan).toEqual({ deleteIds: [], setValidTo: null, create: [range(10000, now, null)] });
  });

  it("stretches the running range when its price does not change", () => {
    const current = stored("base", range(10000, day(1), null));

    expect(planTimelineRebuild([current], product(sale), now)).toEqual({
      deleteIds: [],
      setValidTo: { id: "base", validTo: day(20) },
      create: [range(8000, day(20), day(25)), range(10000, day(25), null)],
    });
  });

  it("closes the running range at now when the price changes", () => {
    const current = stored("base", range(10000, day(1), null));

    expect(planTimelineRebuild([current], product({ priceGross: 12000 }), now)).toEqual({
      deleteIds: [],
      setValidTo: { id: "base", validTo: now },
      create: [range(12000, now, null, { regularGross: 12000, source: PriceSource.BASE })],
    });
  });

  it("removes a running range that starts at now instead of leaving it empty", () => {
    const current = stored("base", range(10000, now, null));

    expect(planTimelineRebuild([current], product({ salePriceGross: 8000 }), now)).toEqual({
      deleteIds: ["base"],
      setValidTo: null,
      create: [range(8000, now, null)],
    });
  });

  it("replaces planned ranges and leaves past ones alone", () => {
    const past = stored("past", range(9000, day(1), day(10)));
    const current = stored("current", range(10000, day(10), day(20)));
    const planned = stored("planned", range(8000, day(20), day(25)));
    const after = stored("after", range(10000, day(25), null));

    const plan = planTimelineRebuild([past, current, planned, after], product(), now);

    expect(plan).toEqual({
      deleteIds: ["planned", "after"],
      setValidTo: { id: "current", validTo: null },
      create: [],
    });
  });

  it("keeps the real start of a sale when a running sale is saved again", () => {
    const current = stored("sale", range(8000, day(1), day(25)));
    const after = stored("after", range(10000, day(25), null));

    const plan = planTimelineRebuild(
      [current, after],
      product({ salePriceGross: 8000, saleStartsAt: day(1), saleEndsAt: day(25) }),
      now,
    );

    expect(plan.setValidTo).toEqual({ id: "sale", validTo: day(25) });
    expect(plan.create).toEqual([range(10000, day(25), null)]);
  });
});

describe("findReductionStart", () => {
  it("returns null at the regular price", () => {
    expect(findReductionStart([range(10000, day(1), null)], now)).toBeNull();
  });

  it("returns the start of the running reduction", () => {
    const ranges = [range(10000, day(1), day(10)), range(8000, day(10), null)];

    expect(findReductionStart(ranges, now)).toEqual(day(10));
  });

  it("treats adjoining reduced ranges as one reduction", () => {
    const ranges = [
      range(10000, day(1), day(5)),
      range(9000, day(5), day(10)),
      range(8000, day(10), null),
    ];

    expect(findReductionStart(ranges, now)).toEqual(day(5));
  });

  it("does not join a reduction separated by the regular price", () => {
    const ranges = [
      range(7000, day(1), day(5)),
      range(10000, day(5), day(10)),
      range(8000, day(10), null),
    ];

    expect(findReductionStart(ranges, now)).toEqual(day(10));
  });
});

describe("findLowestBeforeReduction", () => {
  const reductionStart = day(20);

  it("returns the lowest price from the 30 days before the reduction", () => {
    const ranges = [
      range(10000, daysBefore(reductionStart, 90), day(1)),
      range(9000, day(1), day(5)),
      range(10000, day(5), reductionStart),
      range(8000, reductionStart, null),
    ];

    expect(findLowestBeforeReduction(ranges, reductionStart)).toBe(9000);
  });

  it("ignores prices that ended before the window", () => {
    const windowStart = daysBefore(reductionStart, 30);
    const ranges = [
      range(5000, daysBefore(reductionStart, 90), windowStart),
      range(10000, windowStart, reductionStart),
      range(8000, reductionStart, null),
    ];

    expect(findLowestBeforeReduction(ranges, reductionStart)).toBe(10000);
  });

  it("counts a range that only partly overlaps the window", () => {
    const ranges = [
      range(7000, daysBefore(reductionStart, 40), daysBefore(reductionStart, 29)),
      range(10000, daysBefore(reductionStart, 29), reductionStart),
      range(8000, reductionStart, null),
    ];

    expect(findLowestBeforeReduction(ranges, reductionStart)).toBe(7000);
  });

  it("uses the lowest price since sales began for a shorter sales history", () => {
    const ranges = [range(9500, day(10), reductionStart), range(8000, reductionStart, null)];

    expect(findLowestBeforeReduction(ranges, reductionStart)).toBe(9500);
  });

  it("uses the sale price for a product reduced since its first day", () => {
    expect(findLowestBeforeReduction([range(8000, reductionStart, null)], reductionStart)).toBe(
      8000,
    );
  });

  it("ignores planned prices after the start of the reduction", () => {
    const ranges = [range(8000, reductionStart, day(25)), range(6000, day(25), null)];

    expect(findLowestBeforeReduction(ranges, reductionStart)).toBe(8000);
  });

  it("returns null without any ranges", () => {
    expect(findLowestBeforeReduction([], reductionStart)).toBeNull();
  });
});

describe("resolvePrice", () => {
  it("returns null without a range at the given time", () => {
    expect(resolvePrice([range(10000, day(20), null)], now)).toBeNull();
  });

  it("describes a regular price without an Omnibus notice", () => {
    expect(resolvePrice([range(10000, day(1), null)], now)).toEqual({
      gross: 10000,
      regularGross: 10000,
      isReduced: false,
      lowestPrice30dGross: null,
      reducedUntil: null,
    });
  });

  it("describes a reduced price with its Omnibus reference and end date", () => {
    const ranges = [
      range(10000, daysBefore(now, 60), day(10)),
      range(8000, day(10), day(25)),
      range(10000, day(25), null),
    ];

    expect(resolvePrice(ranges, now)).toEqual({
      gross: 8000,
      regularGross: 10000,
      isReduced: true,
      lowestPrice30dGross: 10000,
      reducedUntil: day(25),
    });
  });

  it("does not treat a plain base price cut as a reduction", () => {
    const ranges = [
      range(10000, day(1), day(10)),
      range(8000, day(10), null, { regularGross: 8000, source: PriceSource.BASE }),
    ];

    expect(resolvePrice(ranges, now)?.isReduced).toBe(false);
  });
});
