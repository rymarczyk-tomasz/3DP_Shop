import { faqsSelect } from "@/lib/admin/catalog-save";
import { categoryPath } from "@/lib/catalog/navigation";
import { categoryOrder } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { richTextOf } from "@/lib/rich-text/clean";
import type {
  AdminCategoryFormData,
  AdminCategoryRow,
  AdminMenuCategory,
} from "@/lib/types/admin-categories";

export async function listCategoryRows(): Promise<AdminCategoryRow[]> {
  const [categories, deleted] = await Promise.all([
    db.category.findMany({
      orderBy: categoryOrder,
      select: {
        id: true,
        slug: true,
        name: true,
        imageUrl: true,
        showInNav: true,
        showOnHome: true,
        updatedAt: true,
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
    }),
    db.product.groupBy({
      by: ["categoryId"],
      where: { deletedAt: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const deletedIn = new Map(deleted.map(({ categoryId, _count }) => [categoryId, _count._all]));
  return categories.map(({ _count, updatedAt, ...category }) => ({
    ...category,
    version: updatedAt.toISOString(),
    products: _count.products,
    deletedProducts: deletedIn.get(category.id) ?? 0,
  }));
}

export function listMenuCategories(): Promise<AdminMenuCategory[]> {
  return db.category.findMany({
    orderBy: categoryOrder,
    select: { id: true, slug: true, name: true, showInNav: true },
  });
}

export async function getAdminCategory(id: string): Promise<AdminCategoryFormData | null> {
  const category = await db.category.findUnique({ where: { id }, include: { faqs: faqsSelect } });
  if (!category) return null;
  const { longDescription, longDescriptionRich } = category;
  return {
    id,
    version: category.updatedAt.toISOString(),
    shopPath: categoryPath(category.slug),
    values: {
      name: category.name,
      slug: category.slug,
      tileSubtitle: category.tileSubtitle ?? "",
      description: category.description ?? "",
      longDescription:
        longDescription === null ? null : richTextOf(longDescriptionRich, longDescription),
      imageUrl: category.imageUrl ?? "",
      faqs: category.faqs,
      showInNav: category.showInNav,
      showOnHome: category.showOnHome,
      seoTitle: category.seoTitle ?? "",
      seoDescription: category.seoDescription ?? "",
    },
  };
}
