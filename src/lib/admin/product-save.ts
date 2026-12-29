import { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { changedFields, chooseSlug, faqsSelect, isSame, saveFaqs } from "@/lib/admin/catalog-save";
import {
  lockProduct,
  refuseProduct,
  startPriceHistory,
  wasPublished,
} from "@/lib/admin/product-changes";
import { productPath } from "@/lib/catalog/navigation";
import { movePath } from "@/lib/catalog/redirects";
import { db } from "@/lib/db";
import { lockMediaFiles } from "@/lib/media/media-files";
import { lockPromotionsForPricing, rebuildPriceTimelineIn } from "@/lib/pricing/price-store";
import {
  currentSaleDates,
  noSaleDates,
  toSaleDates,
  toSaleDays,
  type SaleDates,
} from "@/lib/pricing/sale-plan";
import type { ProductPricing } from "@/lib/types/pricing";
import type { ProductFormData } from "@/lib/validation/product-form";

type Tx = Prisma.TransactionClient;

export const childrenSelect = {
  images: { orderBy: { sortOrder: "asc" }, select: { url: true, alt: true } },
  faqs: faqsSelect,
} satisfies Prisma.ProductSelect;

type Children = Prisma.ProductGetPayload<{ select: typeof childrenSelect }>;
const noChildren: Children = { images: [], faqs: [] };

// One form at a time chooses an address and a SKU, so nothing slips in between the check and
// the save. Taken before any row lock.
export async function lockNames(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('product-names', 0))`;
}

export async function chooseProductSlug(
  tx: Tx,
  data: Pick<ProductFormData, "slug" | "name">,
  own: { id: string; slug: string } | null,
): Promise<string> {
  return chooseSlug(tx, data, {
    pathOf: productPath,
    own: own?.slug ?? null,
    fallback: "produkt",
    holderOf: async (slug) => {
      const product = await tx.product.findUnique({
        where: { slug },
        select: { id: true, deletedAt: true },
      });
      if (!product || product.id === own?.id) return null;
      return product.deletedAt ? "slug_deleted" : "slug_taken";
    },
  });
}

export const findSkuHolder = (tx: Tx, sku: string, ownId?: string) =>
  tx.product.findFirst({
    where: { sku: { equals: sku, mode: "insensitive" }, NOT: { id: ownId } },
    select: { deletedAt: true },
  });

async function checkSku(tx: Tx, sku: string, ownId?: string): Promise<void> {
  const holder = await findSkuHolder(tx, sku, ownId);
  if (holder) refuseProduct(holder.deletedAt ? "sku_deleted" : "sku_taken");
}

async function checkCategory(tx: Tx, categoryId: string): Promise<void> {
  // Held until the save ends, so the category cannot be deleted in between.
  const rows = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "Category" WHERE "id" = ${categoryId} FOR KEY SHARE`;
  if (rows.length === 0) refuseProduct("category_missing");
}

// A promotion may end while the form is open. Saved again as it was, it would come back to life
// until midnight, so the admin has to say what should happen.
function checkSaleEnd(product: ProductPricing, { sale }: ProductFormData, now: Date): void {
  if (!sale || product.salePriceGross === null || currentSaleDates(product, now)) return;
  const { from, to } = toSaleDays(product);
  if (sale.priceGross === product.salePriceGross && sale.from === from && sale.to === to) {
    refuseProduct("sale_ended");
  }
}

// Every column the form owns. The status is not among them: see createProduct and updateProduct.
function columnsOf(data: ProductFormData, saved: SaleDates) {
  const { sale } = data;
  return {
    name: data.name,
    description: data.description.plain,
    descriptionRich: data.description.rich satisfies Prisma.InputJsonValue,
    fitsText: data.fitsText,
    material: data.material,
    color: data.color,
    mounting: data.mounting,
    dimensions: data.dimensions,
    safetyWarnings: data.safetyWarnings,
    safetyInfo: data.safetyInfo,
    categoryId: data.categoryId,
    featured: data.featured,
    badge: data.badge,
    priceGross: data.price,
    vatRate: data.vatRate,
    salePriceGross: sale?.priceGross ?? null,
    ...(sale ? toSaleDates(sale, saved) : noSaleDates),
    availability: data.availability,
    leadTimeDays: data.leadTimeDays,
    salesPaused: data.salesPaused,
    maxQuantityPerOrder: data.maxQuantityPerOrder,
    sku: data.sku,
    weightGrams: data.weightGrams,
    parcelSize: data.parcelSize,
    googleFeedExcluded: data.googleFeedExcluded,
    seoTitle: data.seoTitle,
    seoDescription: data.seoDescription,
  };
}

// The photos are written anew when anything about them changed, the order included. Those that are
// left out lose their file in the retention job.
async function saveChildren(
  tx: Tx,
  productId: string,
  before: Children,
  { photos, faqs }: ProductFormData,
): Promise<void> {
  if (!isSame(before.images, photos)) {
    const known = new Set(before.images.map(({ url }) => url));
    const added = photos.map(({ url }) => url).filter((url) => !known.has(url));
    if (!(await lockMediaFiles(tx, added, "products"))) refuseProduct("photo_missing");
    await tx.productImage.deleteMany({ where: { productId } });
    await tx.productImage.createMany({
      data: photos.map((photo, sortOrder) => ({ ...photo, productId, sortOrder })),
    });
  }
  await saveFaqs(tx, { productId }, before.faqs, faqs);
}

const auditedFields = [
  "slug",
  "sku",
  "status",
  "categoryId",
  "priceGross",
  "vatRate",
  "salePriceGross",
  "saleStartsAt",
  "saleEndsAt",
  "availability",
  "leadTimeDays",
  "salesPaused",
  "maxQuantityPerOrder",
  "weightGrams",
  "parcelSize",
  "featured",
  "badge",
  "googleFeedExcluded",
] as const satisfies (keyof Prisma.ProductGetPayload<object>)[];

type AuditedProduct = Prisma.ProductGetPayload<object>;

const auditValue = (value: AuditedProduct[(typeof auditedFields)[number]]) =>
  value instanceof Date ? value.toISOString() : value;

export const auditView = (
  product: AuditedProduct,
  { images, faqs }: Pick<Children, "images" | "faqs">,
) => ({
  ...Object.fromEntries(auditedFields.map((field) => [field, auditValue(product[field])])),
  photos: images.length,
  faqs: faqs.length,
});

const formChildren = ({ photos, faqs }: ProductFormData): Children => ({ images: photos, faqs });

export async function createProduct(
  data: ProductFormData,
  actor: AuditActor,
): Promise<{ changed: true; productId: string }> {
  return db.$transaction(async (tx) => {
    await lockNames(tx);
    await lockPromotionsForPricing(tx);
    const slug = await chooseProductSlug(tx, data, null);
    await checkSku(tx, data.sku);
    await checkCategory(tx, data.categoryId);

    const created = await tx.product.create({
      data: {
        ...columnsOf(data, noSaleDates),
        slug,
        status: data.status,
      },
    });
    await saveChildren(tx, created.id, noChildren, data);
    if (data.status === ProductStatus.ACTIVE) await startPriceHistory(tx, created.id, new Date());
    await recordAudit(tx, actor, {
      action: "product.create",
      entityType: "Product",
      entityId: created.id,
      after: auditView(created, formChildren(data)),
    });
    return { changed: true, productId: created.id };
  });
}

// `version` is the updatedAt the form was opened with. When someone saved the product since then,
// also from the list, the save is refused, so two forms never overwrite each other in silence.
export async function updateProduct(
  productId: string,
  version: string,
  data: ProductFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string; slug: string }> {
  return db.$transaction(async (tx) => {
    await lockNames(tx);
    await lockPromotionsForPricing(tx);
    const product = await lockProduct(tx, productId);
    if (product.deletedAt) refuseProduct("product_deleted");
    if (product.updatedAt.getTime() !== Date.parse(version)) refuseProduct("product_changed");

    const now = new Date();
    checkSaleEnd(product, data, now);

    const slug = await chooseProductSlug(tx, data, product);
    await checkSku(tx, data.sku, productId);
    if (data.categoryId !== product.categoryId) await checkCategory(tx, data.categoryId);
    const before = await tx.product.findUniqueOrThrow({
      where: { id: productId },
      select: childrenSelect,
    });

    const published = wasPublished(product);
    // A draft is a product nobody has seen, so a published one can only be hidden.
    const status =
      published && data.status === ProductStatus.DRAFT ? ProductStatus.HIDDEN : data.status;
    // Always an update, also when only a photo changed: it gives the product its new version.
    const updated = await tx.product.update({
      where: { id: productId },
      data: {
        ...columnsOf(data, currentSaleDates(product, now) ?? noSaleDates),
        slug,
        status,
      },
    });
    await saveChildren(tx, productId, before, data);
    if (published) {
      await movePath(tx, productPath(product.slug), productPath(slug));
      await rebuildPriceTimelineIn(tx, productId, now);
    } else if (status === ProductStatus.ACTIVE) {
      await startPriceHistory(tx, productId, now);
    }

    await recordAudit(tx, actor, {
      action: "product.update",
      entityType: "Product",
      entityId: productId,
      before: auditView(product, before),
      after: {
        ...auditView(updated, formChildren(data)),
        // Long texts are named, not quoted.
        changedTexts: changedFields(textFields, product, updated),
      },
    });
    const { updatedAt } = await tx.product.findUniqueOrThrow({
      where: { id: productId },
      select: { updatedAt: true },
    });
    return { changed: true, version: updatedAt.toISOString(), slug };
  });
}

const textFields = [
  "name",
  "description",
  "fitsText",
  "material",
  "color",
  "mounting",
  "dimensions",
  "safetyWarnings",
  "safetyInfo",
  "seoTitle",
  "seoDescription",
] as const satisfies (keyof AuditedProduct)[];
