import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { ListCard, Pagination } from "@/components/admin/ListNavigation";
import { ProductFilters } from "@/components/admin/products/ProductFilters";
import { ProductsTable } from "@/components/admin/products/ProductsTable";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminProductsContent as content } from "@/content/pl/admin-products";
import { productFormContent } from "@/content/pl/product-form";
import { parseProductListFilter, productsHref } from "@/lib/admin/product-paths";
import { listAdminCategories, listAdminProducts } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminProductsPageProps = {
  searchParams: Promise<SearchParams>;
};

export default async function AdminProductsPage({ searchParams }: AdminProductsPageProps) {
  const filter = parseProductListFilter(await searchParams);
  await requireAdmin(productsHref(filter));
  const [list, categories] = await Promise.all([listAdminProducts(filter), listAdminCategories()]);
  const filtersHref = productsHref({ ...filter, page: 1 });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading size="panel">
          {content.title} <span className="text-muted">{list.total}</span>
        </PageHeading>
        <ButtonLink href={adminPaths.newProduct}>
          <Plus aria-hidden className="size-5" />
          {productFormContent.add}
        </ButtonLink>
      </div>
      <ProductFilters filter={filter} categories={categories} />
      <ListCard>
        {list.products.length === 0 && (
          <p className="text-muted">
            {filtersHref === adminPaths.products ? content.list.emptyShop : content.list.empty}
          </p>
        )}
        <ProductsTable products={list.products} />
        <Pagination
          label={content.pagination.label}
          page={list.page}
          totalPages={list.totalPages}
          hrefOf={(page) => productsHref({ ...filter, page })}
        />
      </ListCard>
    </div>
  );
}
