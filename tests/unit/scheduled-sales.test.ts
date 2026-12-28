import { describe, expect, it } from "vitest";
import { resolvePrice } from "@/lib/pricing/effective-price";
import { findLowestBeforeReduction, findReductionStart } from "@/lib/pricing/omnibus";
import { buildFutureRanges, planTimelineRebuild } from "@/lib/pricing/price-timeline";
import { previewLowestPrice } from "@/lib/pricing/sale-plan";
import {
  readScheduledSales,
  salesOfProduct,
  scheduledSalePrice,
} from "@/lib/pricing/scheduled-sales";
import type { ProductPricing, ScheduledSale, StoredPriceRange } from "@/lib/types/pricing";

const day = (dayOfNovember: number) => new Date(Date.UTC(2026, 10, dayOfNovember));
const now = day(15);

const product = (overrides: Partial<ProductPricing> = {}): ProductPricing => ({
  priceGross: 10_000,
  salePriceGross: null,
  saleStartsAt: null,
  saleEndsAt: null,
  ...overrides,
});

const sale = (
  id: string,
  percent: number,
  startsAt: Date | null = null,
  endsAt: Date | null = null,
): ScheduledSale => ({ id, name: id, percent, scope: null, startsAt, endsAt });

// One change after another, the way the database keeps them.
function history(
  changes: readonly { at: Date; pricing?: ProductPricing; sales?: ScheduledSale[] }[],
): StoredPriceRange[] {
  let ranges: StoredPriceRange[] = [];
  let counter = 0;
  for (const { at, pricing = product(), sales = [] } of changes) {
    const plan = planTimelineRebuild(ranges, pricing, at, sales);
    ranges = ranges
      .filter(({ id }) => !plan.deleteIds.includes(id))
      .map((range) =>
        range.id === plan.setValidTo?.id ? { ...range, validTo: plan.setValidTo.validTo } : range,
      )
      .concat(plan.create.map((range) => ({ ...range, id: `${++counter}` })));
  }
  return ranges.sort((a, b) => a.validFrom.getTime() - b.validFrom.getTime());
}

const short = (ranges: readonly Omit<StoredPriceRange, "id">[]) =>
  ranges.map(({ effectiveGross, promotionId, validFrom, validTo }) => [
    effectiveGross,
    promotionId,
    validFrom.getUTCDate(),
    validTo?.getUTCDate() ?? null,
  ]);

describe("the price in a scheduled sale", () => {
  it("rounds the discount half up and never makes a product free", () => {
    expect(scheduledSalePrice(5999, 15)).toBe(5099); // 899.85 off
    expect(scheduledSalePrice(10, 5)).toBe(9); // 0.5 off
    expect(scheduledSalePrice(1, 90)).toBe(1);
    expect(scheduledSalePrice(5, 90)).toBe(1);
  });

  it("covers the chosen products and categories, or everything", () => {
    const config = (scope: unknown) => ({
      id: "s",
      name: "s",
      config: { percent: 10, scope },
      startsAt: null,
      endsAt: null,
    });
    const covers = (scope: unknown) =>
      salesOfProduct(readScheduledSales([config(scope)]), { productId: "p", categoryId: "c" })
        .length > 0;
    expect(covers(null)).toBe(true);
    expect(covers({ productIds: ["p"] })).toBe(true);
    expect(covers({ categoryIds: ["c"] })).toBe(true);
    expect(covers({ categoryIds: ["other"], productIds: ["other"] })).toBe(false);
    // Unreadable settings lower nothing.
    expect(covers("everything")).toBe(false);
  });
});

describe("a timeline with scheduled sales", () => {
  it("shows the lowest of the overlapping prices at every moment", () => {
    const ranges = buildFutureRanges(product(), now, [
      sale("long", 10, day(16), day(28)),
      sale("short", 20, day(20), day(22)),
    ]);
    expect(short(ranges)).toEqual([
      [10_000, null, 15, 16],
      [9000, "long", 16, 20],
      [8000, "short", 20, 22],
      [9000, "long", 22, 28],
      [10_000, null, 28, null],
    ]);
  });

  it("lets the lower one win against the price set by hand, without adding them up", () => {
    const byHand = product({ salePriceGross: 8500 });
    expect(short(buildFutureRanges(byHand, now, [sale("s", 10)]))).toEqual([
      [8500, null, 15, null],
    ]);
    expect(short(buildFutureRanges(byHand, now, [sale("s", 20, null, day(20))]))).toEqual([
      [8000, "s", 15, 20],
      [8500, null, 20, null],
    ]);
  });

  it("settles a tie the same way every time", () => {
    const [byHand] = buildFutureRanges(product({ salePriceGross: 9000 }), now, [sale("s", 10)]);
    expect(byHand).toMatchObject({ source: "PRODUCT_SALE", promotionId: null });
    for (const sales of [
      [sale("a", 10), sale("b", 10)],
      [sale("b", 10), sale("a", 10)],
    ]) {
      expect(buildFutureRanges(product(), now, sales)[0].promotionId).toBe("a");
    }
  });

  it("changes nothing when it is worked out again", () => {
    const sales = [sale("s", 10, day(10), day(20))];
    const once = history([{ at: day(1), sales }]);
    const twice = history([
      { at: day(1), sales },
      { at: day(12), sales },
    ]);
    expect(short(twice)).toEqual(short(once));
  });

  it("keeps the real days of a sale that was cancelled early", () => {
    const ranges = history([
      { at: day(1) },
      { at: day(10), sales: [sale("s", 10, null, day(25))] },
      { at: day(12) },
    ]);
    expect(short(ranges)).toEqual([
      [10_000, null, 1, 10],
      [9000, "s", 10, 12],
      [10_000, null, 12, null],
    ]);
  });
});

describe("the lowest price of 30 days with scheduled sales", () => {
  const lowestAt = (ranges: StoredPriceRange[], at: Date) =>
    resolvePrice(ranges, at)?.lowestPrice30dGross;

  it("comes from before a sale that only gets deeper", () => {
    const ranges = history([
      { at: day(1) },
      { at: day(10), sales: [sale("s", 10)] },
      { at: day(12), sales: [sale("s", 20)] },
    ]);
    expect(findReductionStart(ranges, now)).toEqual(day(10));
    expect(lowestAt(ranges, now)).toBe(10_000);
  });

  it("counts a raised price as a new reduction", () => {
    const ranges = history([
      { at: day(1) },
      { at: day(10), sales: [sale("s", 20)] },
      { at: day(12), sales: [sale("s", 10)] },
    ]);
    expect(findReductionStart(ranges, now)).toEqual(day(12));
    expect(lowestAt(ranges, now)).toBe(8000);
  });

  it("counts another promotion right after the first as a new reduction", () => {
    const ranges = history([
      { at: day(1), sales: [sale("a", 10, day(10), day(14)), sale("b", 20, day(14))] },
    ]);
    expect(findReductionStart(ranges, now)).toEqual(day(14));
    expect(lowestAt(ranges, now)).toBe(9000);
    expect(lowestAt(ranges, day(11))).toBe(10_000);
  });

  it("starts again when a cancelled sale is switched back on", () => {
    const sales = [sale("s", 10)];
    const ranges = history([
      { at: day(1) },
      { at: day(10), sales },
      { at: day(12) },
      { at: day(13), sales },
    ]);
    expect(lowestAt(ranges, now)).toBe(9000);
    expect(findLowestBeforeReduction(ranges, day(10))).toBe(10_000);
  });

  it("is shown in the product form the way the shop will show it", () => {
    const ranges = history([{ at: day(1) }]);
    // From the 20th the scheduled sale is lower than the price set by hand.
    const byHand = product({ salePriceGross: 9000, saleStartsAt: day(18) });
    expect(previewLowestPrice(ranges, byHand, now, [sale("s", 20, day(16), day(17))])).toBe(8000);
    expect(previewLowestPrice(ranges, byHand, now)).toBe(10_000);
  });
});
