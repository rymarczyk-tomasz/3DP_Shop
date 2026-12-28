import type { Prisma } from "@/generated/prisma/client";
import { ProductAvailability, ProductStatus } from "@/generated/prisma/enums";
import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { lockPromotionsForPricing, rebuildPriceTimelineIn } from "@/lib/pricing/price-store";
import type { ProductActionRefusal } from "@/lib/types/admin-products";

// The quick changes of the product list. Each one says what the product should become, not "flip
// it", so a second click or a second tab repeats the change instead of undoing it.

export function refuseProduct(code: ProductActionRefusal): never {
  throw new AdminActionError(code);
}

export async function lockProduct(tx: Prisma.TransactionClient, productId: string) {
  await tx.$queryRaw`SELECT 1 FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
  const product = await tx.product.findUnique({ where: { id: productId } });
  return product ?? refuseProduct("not_found");
}

type LockedProduct = Awaited<ReturnType<typeof lockProduct>>;

// The price of a product is offered from its first publication, so its history starts there and
// never earlier (Omnibus counts only prices customers could see). Call after the product is saved,
// in a transaction that began with lockPromotionsForPricing().
export async function startPriceHistory(
  tx: Prisma.TransactionClient,
  productId: string,
  now: Date,
): Promise<void> {
  await tx.product.update({ where: { id: productId }, data: { publishedAt: now } });
  await tx.priceHistory.deleteMany({ where: { productId } });
  await rebuildPriceTimelineIn(tx, productId, now);
}

// Whether customers could ever see the product. Rows made before stage 11b, and by tests, may be
// active without a date.
export function wasPublished(product: Pick<LockedProduct, "publishedAt" | "status">): boolean {
  return product.publishedAt !== null || product.status === ProductStatus.ACTIVE;
}

type QuickChange = {
  audit: string;
  // The fields that change, or null when the product is already as asked.
  change: (product: LockedProduct) => Prisma.ProductUncheckedUpdateInput | null;
  // Runs also on a deleted product.
  onDeleted?: boolean;
};

const auditedFields = [
  "status",
  "availability",
  "leadTimeDays",
  "salesPaused",
] as const satisfies (keyof LockedProduct)[];

const auditView = (product: LockedProduct) => ({
  ...Object.fromEntries(auditedFields.map((field) => [field, product[field]])),
  deleted: product.deletedAt !== null,
});

async function changeProduct(
  productId: string,
  actor: AuditActor,
  { audit, change, onDeleted = false }: QuickChange,
): Promise<{ changed: boolean }> {
  return db.$transaction(async (tx) => {
    await lockPromotionsForPricing(tx);
    const product = await lockProduct(tx, productId);
    if (product.deletedAt && !onDeleted) refuseProduct("product_deleted");
    const data = change(product);
    if (!data) return { changed: false };

    const updated = await tx.product.update({ where: { id: productId }, data });
    if (updated.status === ProductStatus.ACTIVE && !wasPublished(product)) {
      await startPriceHistory(tx, productId, new Date());
    }
    await recordAudit(tx, actor, {
      action: audit,
      entityType: "Product",
      entityId: productId,
      before: auditView(product),
      after: auditView(updated),
    });
    return { changed: true };
  });
}

export function setVisibility(productId: string, visible: boolean, actor: AuditActor) {
  return changeProduct(productId, actor, {
    audit: "product.visibility",
    change: ({ status }) => {
      if ((status === ProductStatus.ACTIVE) === visible) return null;
      return { status: visible ? ProductStatus.ACTIVE : ProductStatus.HIDDEN };
    },
  });
}

export function setSalesPaused(productId: string, salesPaused: boolean, actor: AuditActor) {
  return changeProduct(productId, actor, {
    audit: "product.sales_pause",
    change: (product) => (product.salesPaused === salesPaused ? null : { salesPaused }),
  });
}

// READY keeps the lead time, so switching back is one click again.
export function setAvailability(
  productId: string,
  availability: ProductAvailability,
  leadTimeDays: number | undefined,
  actor: AuditActor,
) {
  return changeProduct(productId, actor, {
    audit: "product.availability",
    change: (product) => {
      const days = leadTimeDays ?? product.leadTimeDays;
      if (availability === ProductAvailability.MADE_TO_ORDER && days === null) {
        refuseProduct("lead_time_required");
      }
      return product.availability === availability && product.leadTimeDays === days
        ? null
        : { availability, leadTimeDays: days };
    },
  });
}

// Soft: orders, prices and photos stay, the address leads to the category.
export function deleteProduct(productId: string, actor: AuditActor) {
  return changeProduct(productId, actor, {
    audit: "product.delete",
    onDeleted: true,
    change: ({ deletedAt }) => (deletedAt ? null : { deletedAt: new Date() }),
  });
}

export function restoreProduct(productId: string, actor: AuditActor) {
  return changeProduct(productId, actor, {
    audit: "product.restore",
    onDeleted: true,
    change: ({ deletedAt }) => (deletedAt ? { deletedAt: null } : null),
  });
}
