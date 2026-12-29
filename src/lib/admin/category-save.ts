import { Prisma } from "@/generated/prisma/client";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { changedFields, chooseSlug, faqsSelect, saveFaqs } from "@/lib/admin/catalog-save";
import { findCategory, lockCategories, refuseCategory } from "@/lib/admin/category-changes";
import { categoryPath } from "@/lib/catalog/navigation";
import { movePath } from "@/lib/catalog/redirects";
import { db } from "@/lib/db";
import { lockMediaFiles } from "@/lib/media/media-files";
import type { CategoryFormData } from "@/lib/validation/category-form";

type Tx = Prisma.TransactionClient;
type SavedCategory = Prisma.CategoryGetPayload<object>;

function chooseCategorySlug(tx: Tx, data: CategoryFormData, own: SavedCategory | null) {
  return chooseSlug(tx, data, {
    pathOf: categoryPath,
    own: own?.slug ?? null,
    fallback: "kategoria",
    holderOf: async (slug) => {
      const holder = await tx.category.findUnique({ where: { slug }, select: { id: true } });
      return holder && holder.id !== own?.id ? "slug_taken" : null;
    },
  });
}

// A new photo has to be a file of the shop. The old one goes away in the retention job.
async function checkPhoto(tx: Tx, url: string | null, before: string | null): Promise<void> {
  if (url === null || url === before) return;
  if (!(await lockMediaFiles(tx, [url], "categories"))) refuseCategory("photo_missing");
}

// Every column the form owns, but the address.
const columnsOf = (data: CategoryFormData) => ({
  name: data.name,
  tileSubtitle: data.tileSubtitle,
  description: data.description,
  longDescription: data.longDescription?.plain ?? null,
  longDescriptionRich: (data.longDescription?.rich ?? Prisma.DbNull) satisfies
    Prisma.InputJsonValue | typeof Prisma.DbNull,
  imageUrl: data.imageUrl,
  showInNav: data.showInNav,
  showOnHome: data.showOnHome,
  seoTitle: data.seoTitle,
  seoDescription: data.seoDescription,
});

const auditView = (category: SavedCategory, faqs: number) => ({
  slug: category.slug,
  showInNav: category.showInNav,
  showOnHome: category.showOnHome,
  photo: category.imageUrl !== null,
  faqs,
});

const textFields = [
  "name",
  "tileSubtitle",
  "description",
  "longDescription",
  "seoTitle",
  "seoDescription",
] as const satisfies (keyof SavedCategory)[];

// A new category goes to the end of the menu.
export function createCategory(
  data: CategoryFormData,
  actor: AuditActor,
): Promise<{ changed: true; categoryId: string }> {
  return db.$transaction(async (tx) => {
    await lockCategories(tx);
    const slug = await chooseCategorySlug(tx, data, null);
    await checkPhoto(tx, data.imageUrl, null);
    const { _max } = await tx.category.aggregate({ _max: { sortOrder: true } });
    const created = await tx.category.create({
      data: { ...columnsOf(data), slug, sortOrder: (_max.sortOrder ?? -1) + 1 },
    });
    await saveFaqs(tx, { categoryId: created.id }, [], data.faqs);
    await recordAudit(tx, actor, {
      action: "category.create",
      entityType: "Category",
      entityId: created.id,
      after: auditView(created, data.faqs.length),
    });
    return { changed: true, categoryId: created.id };
  });
}

// `version` is the updatedAt the form was opened with. When someone saved the category since then,
// also with a switch of the list, the save is refused, so two forms never overwrite each other in
// silence.
export function updateCategory(
  categoryId: string,
  version: string,
  data: CategoryFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string; slug: string }> {
  return db.$transaction(async (tx) => {
    await lockCategories(tx);
    const category = await findCategory(tx, categoryId);
    if (category.updatedAt.getTime() !== Date.parse(version)) refuseCategory("category_changed");

    const slug = await chooseCategorySlug(tx, data, category);
    await checkPhoto(tx, data.imageUrl, category.imageUrl);
    const { faqs } = await tx.category.findUniqueOrThrow({
      where: { id: categoryId },
      select: { faqs: faqsSelect },
    });
    // Always an update, also when only a question changed: it gives the category its new version.
    const updated = await tx.category.update({
      where: { id: categoryId },
      data: { ...columnsOf(data), slug },
    });
    await saveFaqs(tx, { categoryId }, faqs, data.faqs);
    await movePath(tx, categoryPath(category.slug), categoryPath(slug));
    await recordAudit(tx, actor, {
      action: "category.update",
      entityType: "Category",
      entityId: categoryId,
      before: auditView(category, faqs.length),
      after: {
        ...auditView(updated, data.faqs.length),
        // Long texts are named, not quoted.
        changedTexts: changedFields(textFields, category, updated),
      },
    });
    return { changed: true, version: updated.updatedAt.toISOString(), slug };
  });
}
