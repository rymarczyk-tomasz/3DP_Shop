import { z } from "zod";
import { productFormContent } from "@/content/pl/product-form";
import {
  ParcelSize,
  ProductAvailability,
  ProductBadge,
  ProductStatus,
} from "@/generated/prisma/enums";
import { parsePLN } from "@/lib/money";
import { cleanRichText } from "@/lib/rich-text/clean";
import { richTextToPlain } from "@/lib/rich-text/plain";
import { maxLeadTimeDays, productIdSchema } from "@/lib/validation/admin-products";
import { slugSchema } from "@/lib/validation/catalog";
import { warsawDayKey } from "@/lib/warsaw-day";

// The product form. It sends what was typed in ("59,99"), and the server reads it with the same
// schema.

const { errors } = productFormContent;

export const maxPhotos = 12;
export const maxFaqs = 20;
export const maxDescriptionLength = 10_000;
export const vatRates = ["23", "8", "5", "0"] as const;
const maxPriceGross = 10_000_000;

const requiredText = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, errors.tooLong(max));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, errors.tooLong(max))
    .transform((value) => value || null);

function toGrosze(text: string): number | null {
  try {
    const gross = parsePLN(text);
    return gross > 0 && gross <= maxPriceGross ? gross : null;
  } catch {
    return null;
  }
}

const priceSchema = z
  .string()
  .max(20, errors.price)
  .transform((text, context) => {
    const gross = toGrosze(text);
    if (gross !== null) return gross;
    context.addIssue({ code: "custom", message: errors.price });
    return z.NEVER;
  });

function wholeNumber(min: number, max: number) {
  const message = errors.wholeNumber(min, max);
  return z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);
}

const optionalWholeNumber = (min: number, max: number) =>
  z.union(
    [
      z
        .string()
        .trim()
        .length(0)
        .transform(() => null),
      wholeNumber(min, max),
    ],
    { error: errors.wholeNumber(min, max) },
  );

// "" or a real calendar day.
const daySchema = z
  .string()
  .refine(
    (day) => day === "" || (day.startsWith("20") && z.iso.date().safeParse(day).success),
    errors.day,
  );

const descriptionSchema = z.unknown().transform((input, context) => {
  const rich = cleanRichText(input);
  const plain = rich ? richTextToPlain(rich) : "";
  if (rich && plain && plain.length <= maxDescriptionLength) return { rich, plain };
  context.addIssue({
    code: "custom",
    message: plain ? errors.tooLong(maxDescriptionLength) : errors.description,
  });
  return z.NEVER;
});

const saleSchema = z
  .object({
    enabled: z.boolean(),
    price: z.string().max(20, errors.price),
    from: daySchema,
    to: daySchema,
  })
  // Fields of a promotion that is off may hold anything.
  .transform(({ enabled, price, from, to }, context) => {
    if (!enabled) return null;
    const priceGross = toGrosze(price);
    if (priceGross === null) {
      context.addIssue({ code: "custom", message: errors.price, path: ["price"] });
    }
    if (to && from && to < from) {
      context.addIssue({ code: "custom", message: errors.saleOrder, path: ["to"] });
    } else if (to && to < warsawDayKey(new Date())) {
      context.addIssue({ code: "custom", message: errors.saleEnded, path: ["to"] });
    }
    return priceGross === null ? z.NEVER : { priceGross, from, to };
  });

// Also called with a promotion that has errors of its own; those are already on the form.
const isLower = ({ price, sale }: { price: number; sale: { priceGross: number } | null }) =>
  !(sale && sale.priceGross >= price);

// The two fields that decide what a promotion costs, for the preview in the form.
export const salePreviewSchema = z.object({ price: priceSchema, sale: saleSchema }).refine(isLower);

export const productFormSchema = z
  .object({
    name: requiredText(150, errors.name),
    // Empty: made from the name.
    slug: z
      .string()
      .trim()
      .max(100, errors.tooLong(100))
      .refine((value) => value === "" || slugSchema.safeParse(value).success, errors.slug),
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
    faqs: z
      .array(
        z.object({
          question: requiredText(200, errors.question),
          answer: requiredText(2000, errors.answer),
        }),
      )
      .max(maxFaqs, errors.tooManyFaqs(maxFaqs))
      // The shop tells the questions apart by their text.
      .superRefine((faqs, context) => {
        faqs.forEach(({ question }, index) => {
          if (faqs.findIndex((faq) => faq.question === question) < index) {
            context.addIssue({
              code: "custom",
              message: errors.sameQuestion,
              path: [index, "question"],
            });
          }
        });
      }),
    status: z.enum(ProductStatus),
    categoryId: z.string().min(1, errors.category).max(64, errors.category),
    featured: z.boolean(),
    badge: z.union([z.literal(""), z.enum(ProductBadge)]).transform((value) => value || null),
    price: priceSchema,
    vatRate: z.enum(vatRates).transform(Number),
    sale: saleSchema,
    availability: z.enum(ProductAvailability),
    leadTimeDays: z.string().trim().max(20, errors.wholeNumber(1, maxLeadTimeDays)),
    salesPaused: z.boolean(),
    maxQuantityPerOrder: wholeNumber(1, 100),
    sku: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$/, errors.sku),
    weightGrams: optionalWholeNumber(1, 25_000),
    parcelSize: z.enum(ParcelSize),
    googleFeedExcluded: z.boolean(),
    seoTitle: optionalText(70),
    seoDescription: optionalText(200),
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
