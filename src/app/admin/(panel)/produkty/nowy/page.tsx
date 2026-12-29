import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/products/form/ProductForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { productFormContent as content } from "@/content/pl/product-form";
import { listCategoryChoices } from "@/lib/admin/product-form";
import { requireAdmin } from "@/lib/auth/session";
import { fetchShopDetails } from "@/lib/settings/shop-details-store";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.addTitle) },
};

export default async function NewProductPage() {
  await requireAdmin(adminPaths.newProduct);
  const [categories, { producer }] = await Promise.all([listCategoryChoices(), fetchShopDetails()]);
  return <ProductForm product={null} categories={categories} producerMissing={!producer} />;
}
