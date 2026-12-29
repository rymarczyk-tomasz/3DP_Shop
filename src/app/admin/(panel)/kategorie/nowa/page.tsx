import type { Metadata } from "next";
import { CategoryForm } from "@/components/admin/categories/CategoryForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { categoryFormContent as content } from "@/content/pl/category-form";
import { listMenuCategories } from "@/lib/admin/categories";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.addTitle) },
};

export default async function NewCategoryPage() {
  await requireAdmin(adminPaths.newCategory);
  return <CategoryForm category={null} menu={await listMenuCategories()} />;
}
