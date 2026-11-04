import { describe, expect, it } from "vitest";
import { calculateRefund, RefundSelectionError } from "@/lib/orders/refund-amount";
import type { RefundableItem } from "@/lib/types/refund";

// 3 × 33,33 zł with 10 zł of the order discount on this line: 89,99 zł paid.
const holder: RefundableItem = {
  id: "item_holder",
  quantity: 3,
  lineTotalGross: 8_999,
  refundedQuantity: 0,
  refundedGross: 0,
};
const stand: RefundableItem = {
  id: "item_stand",
  quantity: 1,
  lineTotalGross: 11_500,
  refundedQuantity: 0,
  refundedGross: 0,
};
const noShipping = { gross: 1_599, refundedGross: 0, include: false };

describe("calculateRefund", () => {
  it("gives back the whole order: every line as paid and the shipping", () => {
    expect(
      calculateRefund({
        items: [holder, stand],
        selections: [
          { orderItemId: "item_holder", quantity: 3 },
          { orderItemId: "item_stand", quantity: 1 },
        ],
        shipping: { ...noShipping, include: true },
      }),
    ).toEqual({
      lines: [
        { orderItemId: "item_holder", quantity: 3, amountGross: 8_999 },
        { orderItemId: "item_stand", quantity: 1, amountGross: 11_500 },
      ],
      shippingGross: 1_599,
      amountGross: 22_098,
    });
  });

  it("rounds a share of a discounted line half-up to the grosz", () => {
    // 8 999 / 3 = 2 999,67 → 3 000; 2 × 8 999 / 3 = 5 999,33 → 5 999.
    expect(
      calculateRefund({
        items: [holder],
        selections: [{ orderItemId: "item_holder", quantity: 1 }],
        shipping: noShipping,
      }).amountGross,
    ).toBe(3_000);
    expect(
      calculateRefund({
        items: [holder],
        selections: [{ orderItemId: "item_holder", quantity: 2 }],
        shipping: noShipping,
      }).amountGross,
    ).toBe(5_999);
    // Exactly half a grosz goes up: 101 / 2 = 50,5 → 51.
    expect(
      calculateRefund({
        items: [{ ...holder, quantity: 2, lineTotalGross: 101 }],
        selections: [{ orderItemId: "item_holder", quantity: 1 }],
        shipping: noShipping,
      }).amountGross,
    ).toBe(51);
  });

  it("gives the last units the remainder, so partial refunds add up to the line", () => {
    const first = calculateRefund({
      items: [holder],
      selections: [{ orderItemId: "item_holder", quantity: 1 }],
      shipping: noShipping,
    });
    const second = calculateRefund({
      items: [holder],
      selections: [{ orderItemId: "item_holder", quantity: 1 }],
      shipping: noShipping,
    });
    const last = calculateRefund({
      items: [
        { ...holder, refundedQuantity: 2, refundedGross: first.amountGross + second.amountGross },
      ],
      selections: [{ orderItemId: "item_holder", quantity: 1 }],
      shipping: noShipping,
    });
    expect(first.amountGross + second.amountGross + last.amountGross).toBe(8_999);
    expect(last.amountGross).toBe(2_999);
  });

  it("refunds the shipping alone, but only once", () => {
    expect(
      calculateRefund({
        items: [stand],
        selections: [],
        shipping: { ...noShipping, include: true },
      }),
    ).toEqual({ lines: [], shippingGross: 1_599, amountGross: 1_599 });
    expect(() =>
      calculateRefund({
        items: [stand],
        selections: [],
        shipping: { gross: 1_599, refundedGross: 1_599, include: true },
      }),
    ).toThrow(RefundSelectionError);
  });

  it.each([
    ["an unknown item", [{ orderItemId: "nope", quantity: 1 }]],
    ["more units than are left", [{ orderItemId: "item_stand", quantity: 2 }]],
    ["a zero quantity", [{ orderItemId: "item_stand", quantity: 0 }]],
    ["a fractional quantity", [{ orderItemId: "item_holder", quantity: 1.5 }]],
    [
      "the same item twice",
      [
        { orderItemId: "item_holder", quantity: 1 },
        { orderItemId: "item_holder", quantity: 1 },
      ],
    ],
    ["nothing at all", []],
  ])("refuses %s", (_name, selections) => {
    expect(() =>
      calculateRefund({ items: [holder, stand], selections, shipping: noShipping }),
    ).toThrow(RefundSelectionError);
  });

  it("refuses units an earlier refund already took", () => {
    expect(() =>
      calculateRefund({
        items: [{ ...stand, refundedQuantity: 1, refundedGross: 11_500 }],
        selections: [{ orderItemId: "item_stand", quantity: 1 }],
        shipping: noShipping,
      }),
    ).toThrow(RefundSelectionError);
  });
});
