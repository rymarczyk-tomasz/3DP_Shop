import { z } from "zod";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { DiscountType, PromotionKind } from "@/generated/prisma/enums";
import {
  bundlePartKinds,
  maxBundleParts,
  maxPromotionPercent,
  minBundleParts,
  type BundleConfig,
  type BundlePart,
  type DiscountScope,
  type ScheduledSaleConfig,
} from "@/lib/pricing/promotion-config";
import { discountCodePattern } from "@/lib/validation/cart";
import {
  daysField,
  optionalPriceField,
  optionalWholeNumber,
  requiredText,
  toGrosze,
  wholeNumber,
} from "@/lib/validation/form-fields";

// The forms of a discount code and of the automatic promotions. They send what was typed in, and
// the server reads it with the same schemas.

const { errors } = promotionFormContent;

const idField = z.string().min(1).max(64);

// The whole shop, or at least one category or product. An empty choice is refused, because it
// must never turn into the whole shop.
const scopeField = z
  .object({
    kind: z.enum(["all", "selected"]),
    categoryIds: z.array(idField).max(500),
    productIds: z.array(idField).max(5000),
  })
  .transform(({ kind, categoryIds, productIds }, context): DiscountScope | null => {
    if (kind === "all") return null;
    if (categoryIds.length + productIds.length === 0) {
      context.addIssue({ code: "custom", message: errors.scope, path: ["kind"] });
      return z.NEVER;
    }
    return {
      ...(categoryIds.length > 0 ? { categoryIds: [...new Set(categoryIds)] } : {}),
      ...(productIds.length > 0 ? { productIds: [...new Set(productIds)] } : {}),
    };
  });

export type ScopeInput = z.input<typeof scopeField>;

const discountValues: Record<DiscountType, (text: string) => number | string> = {
  PERCENT: (text) => wholeNumber(1, 100).safeParse(text).data ?? errors.wholeNumber(1, 100),
  AMOUNT: (text) => toGrosze(text) ?? errors.price,
  // Not on the screen.
  FREE_SHIPPING: () => 0,
};

const discountField = z
  // Percent or złoty, by the type.
  .object({ type: z.enum(DiscountType), value: z.string() })
  .transform(({ type, value: text }, context) => {
    const value = discountValues[type](text);
    if (typeof value === "number") return { type, value };
    context.addIssue({ code: "custom", message: value, path: ["value"] });
    return z.NEVER;
  });

export const discountCodeFormSchema = z
  .object({
    code: z.string().trim().toUpperCase().regex(discountCodePattern, errors.code),
    discount: discountField,
    minCart: optionalPriceField,
    maxUses: optionalWholeNumber(1, 1_000_000),
    maxUsesPerCustomer: optionalWholeNumber(1, 1000),
    firstOrderOnly: z.boolean(),
    days: daysField,
    scope: scopeField,
    active: z.boolean(),
  })
  .transform(({ discount, minCart, scope, ...data }) => ({
    ...data,
    ...discount,
    minCartGross: minCart,
    // Free shipping covers the whole order.
    scope: discount.type === DiscountType.FREE_SHIPPING ? null : scope,
  }));

export type DiscountCodeFormInput = z.input<typeof discountCodeFormSchema>;
export type DiscountCodeFormData = z.output<typeof discountCodeFormSchema>;

const promotionFields = {
  name: requiredText(60, errors.name),
  percent: wholeNumber(1, maxPromotionPercent),
  days: daysField,
  active: z.boolean(),
};

export const scheduledSaleFormSchema = z
  .object({
    kind: z.literal(PromotionKind.SCHEDULED_SALE),
    ...promotionFields,
    scope: scopeField,
  })
  .transform(({ percent, scope, ...data }) => ({
    ...data,
    config: { percent, scope } satisfies ScheduledSaleConfig,
  }));

export type ScheduledSaleFormInput = z.input<typeof scheduledSaleFormSchema>;

// "product:<id>" or "category:<id>", the value of an option.
export const partValue = ({ kind, id }: BundlePart) => `${kind}:${id}`;

const partField = z.object({ value: z.string() }).transform(({ value }, context): BundlePart => {
  const [kind, id] = value.split(":");
  const part = z.object({ kind: z.enum(bundlePartKinds), id: idField }).safeParse({ kind, id });
  if (part.success) return part.data;
  context.addIssue({ code: "custom", message: errors.part, path: ["value"] });
  return z.NEVER;
});

const partsField = z
  .array(partField)
  .min(minBundleParts, errors.tooFewParts(minBundleParts))
  .max(maxBundleParts, errors.tooManyParts(maxBundleParts))
  .superRefine((parts, context) => {
    parts.forEach((part, index) => {
      if (!part) return;
      if (parts.findIndex((other) => other && partValue(other) === partValue(part)) < index) {
        context.addIssue({ code: "custom", message: errors.samePart, path: [index, "value"] });
      }
    });
  });

export const bundleFormSchema = z
  .object({ kind: z.literal(PromotionKind.BUNDLE), ...promotionFields, parts: partsField })
  .transform(({ percent, parts, ...data }) => ({
    ...data,
    config: { percent, parts } satisfies BundleConfig,
  }));

export type BundleFormInput = z.input<typeof bundleFormSchema>;

const promotionFormSchema = z.union([scheduledSaleFormSchema, bundleFormSchema]);
export type PromotionFormInput = z.input<typeof promotionFormSchema>;
export type PromotionFormData = z.output<typeof promotionFormSchema>;

export const promotionIdSchema = idField;

const existing = z.object({
  id: idField,
  // The state on the screen; see updateDiscountCode().
  version: z.iso.datetime(),
});

export const createDiscountCodeSchema = z.object({ discountCode: discountCodeFormSchema });
export const updateDiscountCodeSchema = existing.extend({ discountCode: discountCodeFormSchema });
export const createPromotionSchema = z.object({ promotion: promotionFormSchema });
export const updatePromotionSchema = existing.extend({ promotion: promotionFormSchema });
export const switchPromotionSchema = z.object({ id: idField, active: z.boolean() });
export const deletePromotionSchema = existing;
