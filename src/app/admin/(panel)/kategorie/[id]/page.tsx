import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryForm } from "@/components/admin/categories/CategoryForm";
import { adminContent } from "@/content/pl/admin";
import { categoryFormContent as content } from "@/content/pl/category-form";
import { getAdminCategory, listMenuCategories } from "@/lib/admin/categories";
import { categoryEditPath } from "@/lib/admin/category-paths";
import { requireAdmin } from "@/lib/auth/session";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { categoryIdSchema } from "@/lib/validation/category-form";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.editTitle) },
};

type EditCategoryPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function EditCategoryPage({ params, searchParams }: EditCategoryPageProps) {
  const id = categoryIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  await requireAdmin(categoryEditPath(id.data));
  const [category, menu, query] = await Promise.all([
    getAdminCategory(id.data),
    listMenuCategories(),
    searchParams,
  ]);
  if (!category) notFound();
  return (
    <CategoryForm category={category} menu={menu} justAdded={firstValue(query.dodano) === "1"} />
  );
}
