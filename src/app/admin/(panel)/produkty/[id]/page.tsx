import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeletedProduct } from "@/components/admin/products/form/DeletedProduct";
import { ProductForm } from "@/components/admin/products/form/ProductForm";
import { adminContent } from "@/content/pl/admin";
import { productFormContent as content } from "@/content/pl/product-form";
import { getAdminProduct, listCategoryChoices } from "@/lib/admin/product-form";
import { productEditPath, productOpenedParams } from "@/lib/admin/product-paths";
import { requireAdmin } from "@/lib/auth/session";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { fetchShopDetails } from "@/lib/settings/shop-details-store";
import { productIdSchema } from "@/lib/validation/admin-products";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.editTitle) },
};

type EditProductPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function EditProductPage({ params, searchParams }: EditProductPageProps) {
  const id = productIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  await requireAdmin(productEditPath(id.data));
  const [product, categories, { producer }, query] = await Promise.all([
    getAdminProduct(id.data),
    listCategoryChoices(),
    fetchShopDetails(),
    searchParams,
  ]);
  if (!product) notFound();
  if (product.deleted) return <DeletedProduct id={product.id} name={product.values.name} />;
  const opened = (["added", "copied"] as const).find(
    (key) => firstValue(query[productOpenedParams[key]]) === "1",
  );
  return (
    <ProductForm
      // A copy opens from the form of its original, which must not keep its state.
      key={product.id}
      product={product}
      categories={categories}
      producerMissing={!producer}
      opened={opened}
    />
  );
}
