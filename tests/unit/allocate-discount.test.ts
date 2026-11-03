import { describe, expect, it } from "vitest";
import { allocateDiscount } from "@/lib/pricing/allocate-discount";

const weights = (...amounts: number[]) =>
  amounts.map((amountGross, index) => ({ id: `line-${index + 1}`, amountGross }));

const total = (shares: Map<string, number>) => [...shares.values()].reduce((a, b) => a + b, 0);

describe("allocateDiscount", () => {
  it("splits a discount in proportion to the lines", () => {
    expect(Object.fromEntries(allocateDiscount(300, weights(1000, 2000)))).toEqual({
      "line-1": 100,
      "line-2": 200,
    });
  });

  it("rounds a single share half-up to the grosz", () => {
    // Exact shares: 0.3, 1.5 and 1.2 grosza. Half-up gives 0, 2 and 1, which already add up.
    expect(Object.fromEntries(allocateDiscount(3, weights(10, 50, 40)))).toEqual({
      "line-1": 0,
      "line-2": 2,
      "line-3": 1,
    });
  });

  it("settles a tie on the earlier line", () => {
    // Exact shares: 0.5 and 1.5 grosze. Half-up gives 1 and 2, one grosz too many. Both were
    // rounded up by the same amount, so the earlier line gives it back.
    const shares = allocateDiscount(2, weights(1, 3));
    expect(total(shares)).toBe(2);
    expect(Object.fromEntries(shares)).toEqual({ "line-1": 0, "line-2": 2 });
  });

  it("always adds up to the discount", () => {
    for (const discount of [1, 7, 99, 101, 1234]) {
      const shares = allocateDiscount(discount, weights(333, 333, 334, 1999, 1));
      expect(total(shares)).toBe(discount);
    }
  });

  it("gives a missing grosz to the share rounded down the most", () => {
    // Exact shares of 10 over three equal lines: 3.33 each, rounded to 3, one grosz short.
    expect(Object.fromEntries(allocateDiscount(10, weights(100, 100, 100)))).toEqual({
      "line-1": 4,
      "line-2": 3,
      "line-3": 3,
    });
  });

  it("takes an extra grosz from the share rounded up the most", () => {
    // Exact shares of 2 over three equal lines: 0.67 each, rounded to 1, one grosz too many.
    expect(Object.fromEntries(allocateDiscount(2, weights(100, 100, 100)))).toEqual({
      "line-1": 0,
      "line-2": 1,
      "line-3": 1,
    });
  });

  it("never gives a line more than its amount", () => {
    const shares = allocateDiscount(1001, weights(1, 1000));
    expect(Object.fromEntries(shares)).toEqual({ "line-1": 1, "line-2": 1000 });
  });

  it("returns zero shares for no discount", () => {
    expect(Object.fromEntries(allocateDiscount(0, weights(500, 500)))).toEqual({
      "line-1": 0,
      "line-2": 0,
    });
  });

  it.each([
    [-1, weights(100)],
    [1.5, weights(100)],
    [101, weights(100)],
    [10, weights(-5, 100)],
  ])("rejects a discount of %j", (discount, lines) => {
    expect(() => allocateDiscount(discount, lines)).toThrow(RangeError);
  });
});
