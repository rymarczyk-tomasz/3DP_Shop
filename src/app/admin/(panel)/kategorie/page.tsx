import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { CategoriesTable } from "@/components/admin/categories/CategoriesTable";
import { ListCard } from "@/components/admin/ListNavigation";
import { ButtonLink } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminCategoriesContent as content } from "@/content/pl/admin-categories";
import { categoryFormContent } from "@/content/pl/category-form";
import { listCategoryRows } from "@/lib/admin/categories";
import { requireAdmin } from "@/lib/auth/session";
import { foldedMenus } from "@/lib/catalog/navigation";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

export default async function AdminCategoriesPage() {
  await requireAdmin(adminPaths.categories);
  const categories = await listCategoryRows();
  const menuNotice = content.menuNotice(foldedMenus(categories));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading size="panel">
          {content.title} <span className="text-muted">{categories.length}</span>
        </PageHeading>
        <ButtonLink href={adminPaths.newCategory}>
          <Plus aria-hidden className="size-5" />
          {categoryFormContent.add}
        </ButtonLink>
      </div>
      {menuNotice && <FormAlert tone="info">{menuNotice}</FormAlert>}
      <ListCard>
        {categories.length > 0 ? (
          <CategoriesTable categories={categories} />
        ) : (
          <p className="text-muted">{content.list.empty}</p>
        )}
      </ListCard>
    </div>
  );
}
