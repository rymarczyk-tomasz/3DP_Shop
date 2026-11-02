import { describe, expect, it } from "vitest";
import { addToCart } from "@/lib/cart/actions";

describe("addToCart", () => {
  it("accepts a valid request", async () => {
    expect(await addToCart({ productId: "abc", quantity: 2 })).toEqual({ ok: true });
  });

  it.each([
    [{ productId: "", quantity: 1 }],
    [{ productId: "abc", quantity: 0 }],
    [{ productId: "abc", quantity: 1.5 }],
    [{ productId: 1, quantity: 1 }],
    [null],
  ])("rejects %j", async (input) => {
    expect(await addToCart(input)).toEqual({ ok: false });
  });
});
