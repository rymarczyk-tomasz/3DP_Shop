import { ProductStatus } from "@/generated/prisma/enums";
import { numberText, priceText } from "@/lib/admin/form-text";
import { wasPublished } from "@/lib/admin/product-changes";
import { isCopySlug } from "@/lib/admin/product-copy";
import { productPath } from "@/lib/catalog/navigation";
import { categoryOrder } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { fetchScheduledSales } from "@/lib/pricing/price-store";
import { currentSaleDates, noSaleDates, toSaleDays } from "@/lib/pricing/sale-plan";
import { richTextOf } from "@/lib/rich-text/clean";
import type { AdminCategoryChoice, AdminProductFormData } from "@/lib/types/product-form";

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
  const sales = await fetchScheduledSales();

  const { priceGross, salePriceGross } = product;
  const saleDates = currentSaleDates(product, now);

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
      // The address of a copy is made again from the name it gets now.
      slug: !wasPublished(product) && isCopySlug(product.slug) ? "" : product.slug,
      description: richTextOf(product.descriptionRich, product.description),
      photos: product.images,
      fitsText: product.fitsText ?? "",
      material: product.material ?? "",
      color: product.color ?? "",
      mounting: product.mounting ?? "",
      dimensions: product.dimensions ?? "",
      safetyWarnings: product.safetyWarnings ?? "",
      safetyInfo: product.safetyInfo ?? "",
      faqs: product.faqs,
      status: product.status,
      categoryId: product.categoryId,
      featured: product.featured,
      badge: product.badge ?? "",
      price: priceText(priceGross),
      // One outside the list stays unselected, so the save asks instead of guessing.
      vatRate: String(product.vatRate),
      sale: {
        enabled: saleDates !== null,
        price: saleDates && salePriceGross !== null ? priceText(salePriceGross) : "",
        ...toSaleDays(saleDates ?? noSaleDates),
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
    ...(saleDates ?? noSaleDates),
    scheduledSales: sales.filter(({ endsAt }) => endsAt === null || endsAt > now),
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
    orderBy: categoryOrder,
    select: { id: true, name: true },
  });
}
