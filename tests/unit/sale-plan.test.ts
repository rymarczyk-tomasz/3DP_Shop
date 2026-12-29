import { describe, expect, it } from "vitest";
import { previewLowestPrice, toSaleDates, toSaleDays } from "@/lib/pricing/sale-plan";
import type { StoredPriceRange } from "@/lib/types/pricing";

const now = new Date("2026-12-28T12:00:00Z");
const noDates = { saleStartsAt: null, saleEndsAt: null };
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

const base = (gross: number, from: Date, to: Date | null): StoredPriceRange => ({
  id: `${gross}-${from.toISOString()}`,
  effectiveGross: gross,
  regularGross: gross,
  source: "BASE",
  promotionId: null,
  validFrom: from,
  validTo: to,
});

describe("days of a promotion", () => {
  it("runs from Polish midnight to the end of the last day", () => {
    const dates = toSaleDates({ from: "2027-01-10", to: "2027-01-12" }, noDates);
    expect(dates.saleStartsAt?.toISOString()).toBe("2027-01-09T23:00:00.000Z");
    expect(dates.saleEndsAt?.toISOString()).toBe("2027-01-12T23:00:00.000Z");
    expect(toSaleDays(dates)).toEqual({ from: "2027-01-10", to: "2027-01-12" });
  });

  it("includes the whole day of a clock change", () => {
    const dates = toSaleDates({ from: "2027-03-28", to: "2027-03-28" }, noDates);
    expect(dates.saleStartsAt?.toISOString()).toBe("2027-03-27T23:00:00.000Z");
    expect(dates.saleEndsAt?.toISOString()).toBe("2027-03-28T22:00:00.000Z");
  });

  it("keeps the exact time of a day that did not change", () => {
    const saved = {
      saleStartsAt: new Date("2026-12-20T09:30:00Z"),
      saleEndsAt: new Date("2027-01-05T10:00:00Z"),
    };
    expect(toSaleDates(toSaleDays(saved), saved)).toEqual(saved);
    expect(toSaleDates({ from: "", to: "" }, saved)).toEqual(noDates);
  });
});

describe("previewLowestPrice", () => {
  const history = [base(4500, daysAgo(60), daysAgo(20)), base(6000, daysAgo(20), null)];
  const pricing = { priceGross: 6000, salePriceGross: 5000, ...noDates };

  it("shows the lowest price of the 30 days before the promotion", () => {
    expect(previewLowestPrice(history, pricing, now)).toBe(4500);
  });

  it("counts the 30 days from the planned start", () => {
    const saleStartsAt = new Date(now.getTime() + 15 * 86_400_000);
    expect(previewLowestPrice(history, { ...pricing, saleStartsAt }, now)).toBe(6000);
  });

  it("keeps the price from before a promotion that is already running", () => {
    const running = [
      base(6000, daysAgo(60), daysAgo(5)),
      { ...base(5000, daysAgo(5), null), regularGross: 6000, source: "PRODUCT_SALE" as const },
    ];
    expect(previewLowestPrice(running, { ...pricing, salePriceGross: 4000 }, now)).toBe(6000);
  });

  it("counts a new regular price only from now on", () => {
    expect(previewLowestPrice(history, { ...pricing, priceGross: 7000 }, now)).toBe(4500);
  });

  it("says nothing without a promotion", () => {
    expect(previewLowestPrice(history, { ...pricing, salePriceGross: null }, now)).toBeNull();
  });
});
