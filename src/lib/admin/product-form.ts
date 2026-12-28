import { ProductStatus } from "@/generated/prisma/enums";
import { wasPublished } from "@/lib/admin/product-changes";
import { productPath } from "@/lib/catalog/navigation";
import { db } from "@/lib/db";
import { groszeToDecimal } from "@/lib/money";
import { toSaleDays } from "@/lib/pricing/sale-plan";
import { richTextOf } from "@/lib/rich-text/clean";
import type { AdminCategoryChoice, AdminProductFormData } from "@/lib/types/product-form";
import { vatRates } from "@/lib/validation/product-form";

const priceText = (gross: number) => groszeToDecimal(gross).replace(".", ",");
const numberText = (value: number | null) => (value === null ? "" : String(value));

export async function getAdminProduct(
  id: string,
  now = new Date(),
): Promise<AdminProductFormData | null> {
  const product = await db.product.findUnique({
    where: { id },
    include: {
      images: { orderBy: { sortOrder: "asc" }, select: { url: true, alt: true } },
      faqs: { orderBy: { sortOrder: "asc" }, select: { question: true, answer: true } },
      priceHistory: true,
    },
  });
  if (!product) return null;

  const { priceGross, salePriceGross, saleStartsAt, saleEndsAt } = product;
  // A promotion that is over opens as switched off, so the next save does not trip over its dates.
  const saleOn = salePriceGross !== null && (saleEndsAt === null || saleEndsAt > now);
  const saleDates = saleOn
    ? { saleStartsAt, saleEndsAt }
    : { saleStartsAt: null, saleEndsAt: null };
  const vatRate = vatRates.find((rate) => rate === String(product.vatRate)) ?? "23";

  return {
    id,
    deleted: product.deletedAt !== null,
    version: product.updatedAt.toISOString(),
    published: wasPublished(product),
    shopPath:
      product.status === ProductStatus.ACTIVE && !product.deletedAt
        ? productPath(product.slug)
        : null,
    values: {
      name: product.name,
      slug: product.slug,
      description: richTextOf(product.descriptionRich, product.description),
      photos: product.images,
      fitsText: product.fitsText ?? "",
      material: product.material ?? "",
      color: product.color ?? "",
      mounting: product.mounting ?? "",
      dimensions: product.dimensions ?? "",
      faqs: product.faqs,
      status: product.status,
      categoryId: product.categoryId,
      featured: product.featured,
      badge: product.badge ?? "",
      price: priceText(priceGross),
      vatRate,
      sale: {
        enabled: saleOn,
        price: saleOn ? priceText(salePriceGross) : "",
        ...toSaleDays(saleDates),
      },
      availability: product.availability,
      leadTimeDays: numberText(product.leadTimeDays),
      salesPaused: product.salesPaused,
      maxQuantityPerOrder: String(product.maxQuantityPerOrder),
      sku: product.sku,
      weightGrams: numberText(product.weightGrams),
      parcelSize: product.parcelSize,
      googleFeedExcluded: product.googleFeedExcluded,
      seoTitle: product.seoTitle ?? "",
      seoDescription: product.seoDescription ?? "",
    },
    ...saleDates,
    readAt: now,
    priceRanges: product.priceHistory.map((range) => ({
      id: range.id,
      effectiveGross: range.effectiveGross,
      regularGross: range.regularGross,
      source: range.source,
      promotionId: range.promotionId,
      validFrom: range.validFrom,
      validTo: range.validTo,
    })),
  };
}

export function listCategoryChoices(): Promise<AdminCategoryChoice[]> {
  return db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
}
