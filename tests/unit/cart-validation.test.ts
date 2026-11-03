import { describe, expect, it } from "vitest";
import { addToCartSchema, discountCodeSchema } from "@/lib/validation/cart";

describe("addToCartSchema", () => {
  it("accepts a valid request", () => {
    expect(addToCartSchema.safeParse({ productId: "abc", quantity: 2 }).success).toBe(true);
  });

  it.each([
    [{ productId: "", quantity: 1 }],
    [{ productId: "abc", quantity: 0 }],
    [{ productId: "abc", quantity: 1.5 }],
    [{ productId: "abc", quantity: 1001 }],
    [{ productId: 1, quantity: 1 }],
    [null],
  ])("rejects %j", (input) => {
    expect(addToCartSchema.safeParse(input).success).toBe(false);
  });
});

describe("discountCodeSchema", () => {
  it("normalises the code", () => {
    expect(discountCodeSchema.parse({ code: "  witaj10 " })).toEqual({ code: "WITAJ10" });
  });

  it.each(["", "A", "WITAJ 10", "KOD%", "X".repeat(33)])("rejects %j", (code) => {
    expect(discountCodeSchema.safeParse({ code }).success).toBe(false);
  });
});
