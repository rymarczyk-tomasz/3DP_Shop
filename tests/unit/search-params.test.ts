import { describe, expect, it } from "vitest";
import { firstValue, parsePage } from "@/lib/search-params";

describe("firstValue", () => {
  it("takes the first of a repeated parameter", () => {
    expect(firstValue(["a", "b"])).toBe("a");
    expect(firstValue("a")).toBe("a");
    expect(firstValue(undefined)).toBeUndefined();
  });
});

describe("parsePage", () => {
  it("reads a page number", () => {
    expect(parsePage("7")).toBe(7);
    expect(parsePage(["3", "9"])).toBe(3);
  });

  it("falls back to the first page for anything else", () => {
    for (const value of [undefined, "", "0", "-2", "1.5", "abc"]) expect(parsePage(value)).toBe(1);
  });

  it("falls back to the first page past the limit of the list", () => {
    expect(parsePage("99999")).toBe(99_999);
    expect(parsePage("100000")).toBe(1);
    expect(parsePage("9999", 9_999)).toBe(9_999);
    expect(parsePage("10000", 9_999)).toBe(1);
  });
});
