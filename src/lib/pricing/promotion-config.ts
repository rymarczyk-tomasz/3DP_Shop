import { z } from "zod";

// What the panel stores in DiscountCode.scope and AutoPromotion.config.

const idSchema = z.string().min(1).max(64);

// null means the whole shop, and only null does. Both lists given means either one matches.
export const discountScopeSchema = z
  .object({
    productIds: z.array(idSchema).optional(),
    categoryIds: z.array(idSchema).optional(),
  })
  .strict()
  .refine(({ productIds = [], categoryIds = [] }) => productIds.length + categoryIds.length > 0);

export type DiscountScope = z.infer<typeof discountScopeSchema>;

export function inScope(
  product: { productId: string; categoryId: string },
  scope: DiscountScope | null,
): boolean {
  if (!scope) {
    return true;
  }
  return Boolean(
    scope.productIds?.includes(product.productId) ||
    scope.categoryIds?.includes(product.categoryId),
  );
}

// Never the whole price: a free product would need a checkout without a payment.
export const maxPromotionPercent = 90;
const percentSchema = z.number().int().min(1).max(maxPromotionPercent);

export const scheduledSaleConfigSchema = z
  .object({ percent: percentSchema, scope: discountScopeSchema.nullable() })
  .strict();

export type ScheduledSaleConfig = z.infer<typeof scheduledSaleConfigSchema>;

export const bundlePartKinds = ["product", "category"] as const;
export const minBundleParts = 2;
export const maxBundleParts = 6;

// One set is one unit of every part.
export const bundleConfigSchema = z
  .object({
    percent: percentSchema,
    parts: z
      .array(z.object({ kind: z.enum(bundlePartKinds), id: idSchema }).strict())
      .min(minBundleParts)
      .max(maxBundleParts)
      // The same part twice would ask for two units and get one.
      .refine(
        (parts) => new Set(parts.map(({ kind, id }) => `${kind}:${id}`)).size === parts.length,
      ),
  })
  .strict();

export type BundleConfig = z.infer<typeof bundleConfigSchema>;
export type BundlePart = BundleConfig["parts"][number];
