import { describe, expect, it } from "vitest";
import { z } from "zod";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { readOrderDiscounts } from "@/lib/orders/order-discounts";
import { promotionStateOf } from "@/lib/pricing/promotion-state";
import {
  bundleFormSchema,
  discountCodeFormSchema,
  scheduledSaleFormSchema,
} from "@/lib/validation/promotion-forms";
import { bundleInput, discountCodeInput, scheduledSaleInput } from "../helpers/promotion-forms";

const { errors } = promotionFormContent;

const problemsOf = (schema: z.ZodType, input: unknown) =>
  Object.fromEntries(
    (schema.safeParse(input).error?.issues ?? []).map(({ path, message }) => [
      path.join("."),
      message,
    ]),
  );

describe("the form of a discount code", () => {
  const problems = (changes: Parameters<typeof discountCodeInput>[0]) =>
    problemsOf(discountCodeFormSchema, discountCodeInput(changes));

  it("reads what was typed in", () => {
    expect(
      discountCodeFormSchema.parse(
        discountCodeInput({
          code: "  witaj-10 ",
          discount: { type: "AMOUNT", value: "12,50" },
          minCart: "100",
          maxUses: "5",
          maxUsesPerCustomer: "1",
          scope: { kind: "selected", categoryIds: ["c", "c"], productIds: [] },
        }),
      ),
    ).toMatchObject({
      code: "WITAJ-10",
      type: "AMOUNT",
      value: 1250,
      minCartGross: 10_000,
      maxUses: 5,
      maxUsesPerCustomer: 1,
      scope: { categoryIds: ["c"] },
    });
    expect(discountCodeFormSchema.parse(discountCodeInput())).toMatchObject({
      minCartGross: null,
      maxUses: null,
      maxUsesPerCustomer: null,
      scope: null,
    });
  });

  it("names what is wrong", () => {
    expect(problems({ code: "łąka" })).toEqual({ code: errors.code });
    for (const value of ["", "0", "101", "10,5"]) {
      expect(problems({ discount: { type: "PERCENT", value } })).toEqual({
        "discount.value": errors.wholeNumber(1, 100),
      });
    }
    expect(problems({ discount: { type: "AMOUNT", value: "0" } })).toEqual({
      "discount.value": errors.price,
    });
    expect(problems({ days: { from: "2099-02-02", to: "2099-02-01" } })).toEqual({
      "days.to": errors.dayOrder,
    });
  });

  it("never turns an empty choice into the whole shop", () => {
    const empty = { kind: "selected" as const, categoryIds: [], productIds: [] };
    expect(problems({ scope: empty })).toEqual({ "scope.kind": errors.scope });
    expect(problemsOf(scheduledSaleFormSchema, scheduledSaleInput({ scope: empty }))).toEqual({
      "scope.kind": errors.scope,
    });
  });

  it("gives free shipping no value and no scope", () => {
    expect(
      discountCodeFormSchema.parse(
        discountCodeInput({
          discount: { type: "FREE_SHIPPING", value: "10" },
          scope: { kind: "selected", categoryIds: ["c"], productIds: [] },
        }),
      ),
    ).toMatchObject({ value: 0, scope: null });
  });
});

describe("the forms of automatic promotions", () => {
  it("allows from 1 to 90 percent", () => {
    for (const percent of ["", "0", "91", "100"]) {
      const problem = { percent: errors.wholeNumber(1, 90) };
      expect(problemsOf(scheduledSaleFormSchema, scheduledSaleInput({ percent }))).toEqual(problem);
      expect(problemsOf(bundleFormSchema, bundleInput({ percent }))).toEqual(problem);
    }
  });

  it("reads the parts of a bundle", () => {
    expect(bundleFormSchema.parse(bundleInput()).config).toEqual({
      percent: 15,
      parts: [
        { kind: "product", id: "a" },
        { kind: "category", id: "b" },
      ],
    });
  });

  it("refuses an empty, a repeated and a missing part", () => {
    const parts = (...values: string[]) =>
      problemsOf(bundleFormSchema, bundleInput({ parts: values.map((value) => ({ value })) }));
    expect(parts("product:a", "")).toEqual({ "parts.1.value": errors.part });
    expect(parts("product:a", "shop:b")).toEqual({ "parts.1.value": errors.part });
    expect(parts("product:a", "product:a")).toEqual({ "parts.1.value": errors.samePart });
    expect(parts("product:a")).toEqual({ parts: errors.tooFewParts(2) });
  });
});

describe("promotionStateOf", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  const before = new Date("2026-12-27T12:00:00Z");
  const after = new Date("2026-12-29T12:00:00Z");
  const stateOf = (changes: Partial<Parameters<typeof promotionStateOf>[0]>) =>
    promotionStateOf({ active: true, startsAt: null, endsAt: null, ...changes }, now);

  it("says what the code or the promotion does now", () => {
    expect(stateOf({})).toBe("active");
    expect(stateOf({ startsAt: now })).toBe("active");
    expect(stateOf({ startsAt: after })).toBe("planned");
    expect(stateOf({ endsAt: now })).toBe("ended");
    expect(stateOf({ endsAt: after, startsAt: before })).toBe("active");
    expect(stateOf({ maxUses: 2, usedCount: 2 })).toBe("used_up");
    expect(stateOf({ maxUses: 2, usedCount: 1 })).toBe("active");
    expect(stateOf({ active: false, endsAt: before })).toBe("off");
  });
});

describe("readOrderDiscounts", () => {
  const order = (changes: Partial<Parameters<typeof readOrderDiscounts>[0]>) =>
    readOrderDiscounts({
      discountGross: 1000,
      discountCode: null,
      promotionDiscounts: null,
      ...changes,
    });
  const bundle = { id: "b", name: "Zestaw", amountGross: 700 };

  it("splits the discount into the bundles and the code", () => {
    const rows = order({ discountCode: "WITAJ10", promotionDiscounts: [bundle] });
    expect(rows).toEqual([
      { label: "Zestaw", amountGross: 700 },
      { label: expect.stringContaining("WITAJ10"), amountGross: 300 },
    ]);
  });

  it("shows one row for an order without a bundle or with an unreadable snapshot", () => {
    for (const promotionDiscounts of [null, "x", [{ ...bundle, amountGross: 1001 }]]) {
      expect(order({ discountCode: "WITAJ10", promotionDiscounts })).toEqual([
        { label: expect.stringContaining("WITAJ10"), amountGross: 1000 },
      ]);
    }
    expect(order({ discountGross: 0 })).toEqual([]);
  });
});
