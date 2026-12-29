import type {
  BundleFormInput,
  DiscountCodeFormInput,
  ScheduledSaleFormInput,
} from "@/lib/validation/promotion-forms";

// Forms the panel accepts, as typed in.

export const discountCodeInput = (
  changes: Partial<DiscountCodeFormInput> = {},
): DiscountCodeFormInput => ({
  code: "KOD10",
  discount: { type: "PERCENT", value: "10" },
  minCart: "",
  maxUses: "",
  maxUsesPerCustomer: "",
  firstOrderOnly: false,
  days: { from: "", to: "" },
  scope: { kind: "all", categoryIds: [], productIds: [] },
  active: true,
  ...changes,
});

export const scheduledSaleInput = (
  changes: Partial<ScheduledSaleFormInput> = {},
): ScheduledSaleFormInput => ({
  kind: "SCHEDULED_SALE",
  name: "Black Friday",
  percent: "20",
  days: { from: "", to: "" },
  scope: { kind: "selected", categoryIds: [], productIds: ["product"] },
  active: true,
  ...changes,
});

export const bundleInput = (changes: Partial<BundleFormInput> = {}): BundleFormInput => ({
  kind: "BUNDLE",
  name: "Zestaw do szafy",
  percent: "15",
  days: { from: "", to: "" },
  parts: [{ value: "product:a" }, { value: "category:b" }],
  active: true,
  ...changes,
});
