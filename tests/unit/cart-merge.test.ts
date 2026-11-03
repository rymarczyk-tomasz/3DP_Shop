import { describe, expect, it } from "vitest";
import { mergeCarts } from "@/lib/cart/merge";

const limits = new Map([
  ["a", 10],
  ["b", 3],
  ["c", 10],
]);

describe("mergeCarts", () => {
  it("adds quantities of the same product", () => {
    const merged = mergeCarts(
      { items: [{ productId: "a", quantity: 2 }], discountCode: null },
      {
        items: [
          { productId: "a", quantity: 3 },
          { productId: "c", quantity: 1 },
        ],
        discountCode: null,
      },
      limits,
    );
    expect(merged.items).toEqual([
      { productId: "a", quantity: 5 },
      { productId: "c", quantity: 1 },
    ]);
  });

  it("stops at the product's quantity limit", () => {
    const merged = mergeCarts(
      { items: [{ productId: "b", quantity: 2 }], discountCode: null },
      { items: [{ productId: "b", quantity: 2 }], discountCode: null },
      limits,
    );
    expect(merged.items).toEqual([{ productId: "b", quantity: 3 }]);
  });

  it("drops products that are no longer for sale", () => {
    const merged = mergeCarts(
      { items: [{ productId: "gone", quantity: 1 }], discountCode: null },
      { items: [{ productId: "a", quantity: 1 }], discountCode: null },
      limits,
    );
    expect(merged.items).toEqual([{ productId: "a", quantity: 1 }]);
  });

  it("keeps the account code and otherwise takes the guest code", () => {
    const empty = { items: [] };
    expect(
      mergeCarts({ ...empty, discountCode: "KONTO" }, { ...empty, discountCode: "GOSC" }, limits)
        .discountCode,
    ).toBe("KONTO");
    expect(
      mergeCarts({ ...empty, discountCode: null }, { ...empty, discountCode: "GOSC" }, limits)
        .discountCode,
    ).toBe("GOSC");
  });

  it("returns an empty cart for two empty carts", () => {
    expect(
      mergeCarts({ items: [], discountCode: null }, { items: [], discountCode: null }, limits),
    ).toEqual({ items: [], discountCode: null });
  });
});
