import { z } from "zod";
import { productFormContent } from "@/content/pl/product-form";
import {
  ParcelSize,
  ProductAvailability,
  ProductBadge,
  ProductStatus,
} from "@/generated/prisma/enums";
import { maxLeadTimeDays, productIdSchema } from "@/lib/validation/admin-products";
import {
  checkDays,
  faqsField,
  optionalText,
  optionalWholeNumber,
  priceField,
  requiredText,
  richTextField,
  seoFields,
  slugField,
  toGrosze,
  vatRateField,
  wholeNumber,
} from "@/lib/validation/form-fields";

// The product form. It sends what was typed in ("59,99"), and the server reads it with the same
// schema.

const { errors } = productFormContent;

export const maxProductNameLength = 150;
export const maxSkuLength = 40;
export const maxPhotos = 12;
export const maxDescriptionLength = 10_000;
const maxSafetyLength = 2000;
const descriptionSchema = richTextField(maxDescriptionLength).transform((text, context) => {
  if (text) return text;
  context.addIssue({ code: "custom", message: errors.description });
  return z.NEVER;
});

const saleSchema = z
  .object({ enabled: z.boolean(), price: z.string(), from: z.string(), to: z.string() })
  // The fields of a promotion that is off are not on the screen, so they may hold anything.
  .transform(({ enabled, price, from, to }, context) => {
    if (!enabled) return null;
    const refuse = (field: "price" | "from" | "to", message: string) =>
      context.addIssue({ code: "custom", message, path: [field] });

    const priceGross = toGrosze(price);
    if (priceGross === null) refuse("price", errors.price);
    checkDays({ from, to }, refuse);
    return priceGross === null ? z.NEVER : { priceGross, from, to };
  });

// Also called with a promotion that has errors of its own; those are already on the form.
const isLower = ({ price, sale }: { price: number; sale: { priceGross: number } | null }) =>
  !(sale && sale.priceGross >= price);

// The two fields that decide what a promotion costs, for the preview in the form.
export const salePreviewSchema = z.object({ price: priceField, sale: saleSchema }).refine(isLower);

export const productFormSchema = z
  .object({
    name: requiredText(maxProductNameLength, errors.name),
    slug: slugField,
    description: descriptionSchema,
    photos: z
      .array(z.object({ url: z.string().min(1).max(300), alt: requiredText(200, errors.alt) }))
      .max(maxPhotos, errors.tooManyPhotos(maxPhotos))
      .refine(
        (photos) => new Set(photos.map(({ url }) => url)).size === photos.length,
        errors.samePhoto,
      ),
    fitsText: optionalText(200),
    material: optionalText(100),
    color: optionalText(100),
    mounting: optionalText(200),
    dimensions: optionalText(100),
    safetyWarnings: optionalText(maxSafetyLength),
    safetyInfo: optionalText(maxSafetyLength),
    faqs: faqsField,
    status: z.enum(ProductStatus),
    categoryId: z.string().min(1, errors.category).max(64, errors.category),
    featured: z.boolean(),
    badge: z.union([z.literal(""), z.enum(ProductBadge)]).transform((value) => value || null),
    price: priceField,
    vatRate: vatRateField,
    sale: saleSchema,
    availability: z.enum(ProductAvailability),
    leadTimeDays: z.string().trim(),
    salesPaused: z.boolean(),
    maxQuantityPerOrder: wholeNumber(1, 100),
    sku: z
      .string()
      .trim()
      .max(maxSkuLength, errors.sku)
      .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, errors.sku),
    weightGrams: optionalWholeNumber(1, 25_000),
    parcelSize: z.enum(ParcelSize),
    googleFeedExcluded: z.boolean(),
    ...seoFields,
  })
  .superRefine((product, context) => {
    if (!isLower(product)) {
      context.addIssue({ code: "custom", message: errors.saleNotLower, path: ["sale", "price"] });
    }
  })
  // The days matter, and are on the screen, only for a product made to order. For a ready one
  // they are kept for later when they make sense.
  .transform(({ leadTimeDays, ...product }, context) => {
    const days = wholeNumber(1, maxLeadTimeDays).safeParse(leadTimeDays);
    if (!days.success && product.availability === ProductAvailability.MADE_TO_ORDER) {
      context.addIssue({
        code: "custom",
        message: leadTimeDays ? errors.wholeNumber(1, maxLeadTimeDays) : errors.leadTime,
        path: ["leadTimeDays"],
      });
    }
    return { ...product, leadTimeDays: days.success ? days.data : null };
  });

export type ProductFormInput = z.input<typeof productFormSchema>;
export type ProductFormData = z.output<typeof productFormSchema>;

export const createProductSchema = z.object({ product: productFormSchema });
export const updateProductSchema = z.object({
  productId: productIdSchema,
  // The state the form was opened with; see updateProduct().
  version: z.iso.datetime(),
  product: productFormSchema,
});
