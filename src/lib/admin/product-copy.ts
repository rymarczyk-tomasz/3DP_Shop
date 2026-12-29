import type { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";
import { productFormContent } from "@/content/pl/product-form";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { lockProduct, refuseProduct } from "@/lib/admin/product-changes";
import {
  auditView,
  childrenSelect,
  chooseProductSlug,
  findSkuHolder,
  lockNames,
} from "@/lib/admin/product-save";
import { db } from "@/lib/db";
import { lockPromotionsForPricing } from "@/lib/pricing/price-store";
import { slugify } from "@/lib/slug";
import { maxProductNameLength, maxSkuLength } from "@/lib/validation/product-form";

type Tx = Prisma.TransactionClient;

const skuSuffix = "-KOPIA";

// A copy that still has the name and the address it was created with ("uchwyt-kopia-2"). An address
// the owner typed in is not one.
export function hasCopySlug({ name, slug }: { name: string; slug: string }): boolean {
  const generated = slugify(name);
  return (
    name.endsWith(productFormContent.copySuffix) &&
    slug.startsWith(generated) &&
    /^(-\d+)?$/.test(slug.slice(generated.length))
  );
}

const withSuffix = (text: string, suffix: string, maxLength: number) =>
  `${text.slice(0, maxLength - suffix.length).trimEnd()}${suffix}`;

// "PST-01-KOPIA", then "PST-01-KOPIA-2". Call under lockNames().
async function chooseCopySku(tx: Tx, sku: string): Promise<string> {
  for (let number = 1; number <= 100; number += 1) {
    const suffix = number === 1 ? skuSuffix : `${skuSuffix}-${number}`;
    const candidate = withSuffix(sku, suffix, maxSkuLength);
    if (!(await findSkuHolder(tx, candidate))) return candidate;
  }
  return refuseProduct("sku_taken");
}

// A new draft with what describes the product and how it is sold. Not copied: promotions, the price
// history and the date of publication (Omnibus counts only prices customers saw), the badge and the
// place on the home page (earned by the other product), the pause, the texts for Google (two pages
// must not have the same ones), articles, orders and the Allegro offer.
//
// The photos keep their addresses. A file stays until no product uses it (isUsed() in
// src/lib/media/media-files.ts), so neither product can take a photo away from the other. The row of
// the source is locked, so its photos are in use for as long as this runs.
export async function duplicateProduct(
  sourceId: string,
  actor: AuditActor,
): Promise<{ changed: true; productId: string }> {
  return db.$transaction(async (tx) => {
    await lockNames(tx);
    await lockPromotionsForPricing(tx);
    const source = await lockProduct(tx, sourceId);
    if (source.deletedAt) refuseProduct("product_deleted");
    const { images, faqs } = await tx.product.findUniqueOrThrow({
      where: { id: sourceId },
      select: childrenSelect,
    });

    const name = withSuffix(source.name, productFormContent.copySuffix, maxProductNameLength);
    const created = await tx.product.create({
      data: {
        name,
        slug: await chooseProductSlug(tx, { slug: "", name }, null),
        sku: await chooseCopySku(tx, source.sku),
        status: ProductStatus.DRAFT,
        description: source.description,
        descriptionRich: source.descriptionRich ?? undefined,
        fitsText: source.fitsText,
        material: source.material,
        color: source.color,
        mounting: source.mounting,
        dimensions: source.dimensions,
        safetyWarnings: source.safetyWarnings,
        safetyInfo: source.safetyInfo,
        categoryId: source.categoryId,
        priceGross: source.priceGross,
        vatRate: source.vatRate,
        availability: source.availability,
        leadTimeDays: source.leadTimeDays,
        maxQuantityPerOrder: source.maxQuantityPerOrder,
        weightGrams: source.weightGrams,
        parcelSize: source.parcelSize,
        googleFeedExcluded: source.googleFeedExcluded,
        images: { create: images.map((image, sortOrder) => ({ ...image, sortOrder })) },
        faqs: { create: faqs.map((faq, sortOrder) => ({ ...faq, sortOrder })) },
      },
    });
    await recordAudit(tx, actor, {
      action: "product.duplicate",
      entityType: "Product",
      entityId: created.id,
      after: { ...auditView(created, { images, faqs }), copyOf: sourceId },
    });
    return { changed: true, productId: created.id };
  });
}
