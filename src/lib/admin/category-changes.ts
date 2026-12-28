import type { Prisma, Product } from "@/generated/prisma/client";
import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { isSame } from "@/lib/admin/catalog-save";
import { wasPublished } from "@/lib/admin/product-changes";
import { categoryPath } from "@/lib/catalog/navigation";
import { categoryOrder } from "@/lib/catalog/queries";
import { movePath } from "@/lib/catalog/redirects";
import { db } from "@/lib/db";
import { lockPromotionsForPricing, rebuildLockedTimelines } from "@/lib/pricing/price-store";
import type { CategoryActionRefusal } from "@/lib/types/admin-categories";

// The quick changes of the category list: visibility, order and deletion.

type Tx = Prisma.TransactionClient;

export function refuseCategory(code: CategoryActionRefusal): never {
  throw new AdminActionError(code);
}

// Every change of any category runs one after another. There are only a few of them, and their
// order and addresses depend on each other. Taken before any row lock.
export async function lockCategories(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('categories', 0))`;
}

export async function findCategory(tx: Tx, id: string) {
  return (await tx.category.findUnique({ where: { id } })) ?? refuseCategory("not_found");
}

// Says what the category should become, not "flip it", so a second click changes nothing.
export function setCategoryVisibility(
  categoryId: string,
  place: "showInNav" | "showOnHome",
  visible: boolean,
  actor: AuditActor,
): Promise<{ changed: boolean }> {
  return db.$transaction(async (tx) => {
    await lockCategories(tx);
    const category = await findCategory(tx, categoryId);
    if (category[place] === visible) return { changed: false };
    // Also a new version, because the form has the same switch.
    await tx.category.update({ where: { id: categoryId }, data: { [place]: visible } });
    await recordAudit(tx, actor, {
      action: "category.visibility",
      entityType: "Category",
      entityId: categoryId,
      before: { [place]: category[place] },
      after: { [place]: visible },
    });
    return { changed: true };
  });
}

// `order` is the list on the admin's screen. When it is no longer the saved one, the move is
// refused, so two tabs never undo each other's work in silence.
export function moveCategory(
  categoryId: string,
  order: readonly string[],
  to: number,
  actor: AuditActor,
): Promise<{ changed: boolean }> {
  return db.$transaction(async (tx) => {
    await lockCategories(tx);
    const saved = await tx.category.findMany({ orderBy: categoryOrder, select: { id: true } });
    const ids = saved.map(({ id }) => id);
    if (!isSame(ids, order)) refuseCategory("order_changed");
    const from = ids.indexOf(categoryId);
    if (from === -1) refuseCategory("not_found");
    const position = Math.min(to, ids.length - 1);
    if (position === from) return { changed: false };

    ids.splice(position, 0, ...ids.splice(from, 1));
    // Not through Prisma, which would set updatedAt: the form does not hold the order, so one that
    // is open can still be saved.
    await tx.$executeRaw`
      UPDATE "Category" SET "sortOrder" = "row"."position" - 1
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS "row" ("id", "position")
      WHERE "Category"."id" = "row"."id"`;
    await recordAudit(tx, actor, {
      action: "category.move",
      entityType: "Category",
      entityId: categoryId,
      before: { position: from },
      after: { position },
    });
    return { changed: true };
  });
}

// Only a category without products that still exist can be deleted. Another one takes over the
// rest: its address and the older ones that led to it, and the deleted products, whose addresses
// lead to their category. So no known address ends in a 404, and a product can still be restored.
// `version` is the updatedAt on the admin's screen: work saved since then is not deleted unseen.
export function deleteCategory(
  categoryId: string,
  version: string,
  successorId: string,
  actor: AuditActor,
): Promise<{ changed: true }> {
  return db.$transaction(async (tx) => {
    await lockCategories(tx);
    await lockPromotionsForPricing(tx);
    // A product saved into this category at the same moment waits here, or is seen below.
    await tx.$queryRaw`SELECT 1 FROM "Category" WHERE "id" = ${categoryId} FOR UPDATE`;
    const category = await findCategory(tx, categoryId);
    if (category.updatedAt.getTime() !== Date.parse(version)) refuseCategory("deletion_outdated");
    const successor =
      successorId === categoryId
        ? null
        : await tx.category.findUnique({ where: { id: successorId }, select: { slug: true } });
    if (!successor) return refuseCategory("successor_missing");

    const products = await tx.$queryRaw<
      Pick<Product, "id" | "deletedAt" | "publishedAt" | "status">[]
    >`
      SELECT "id", "deletedAt", "publishedAt", "status" FROM "Product" WHERE "categoryId" = ${categoryId}
      ORDER BY "id" FOR UPDATE`;
    if (products.some(({ deletedAt }) => deletedAt === null)) refuseCategory("has_products");

    await tx.product.updateMany({ where: { categoryId }, data: { categoryId: successorId } });
    // A scheduled sale may cover one of the two categories.
    const published = products.filter(wasPublished).map(({ id }) => id);
    await rebuildLockedTimelines(tx, published, new Date());
    await tx.faqItem.deleteMany({ where: { categoryId } });
    await tx.category.delete({ where: { id: categoryId } });
    await movePath(tx, categoryPath(category.slug), categoryPath(successor.slug));
    await recordAudit(tx, actor, {
      action: "category.delete",
      entityType: "Category",
      entityId: categoryId,
      before: { slug: category.slug },
      after: { successorId, movedProducts: products.length },
    });
    return { changed: true };
  });
}
