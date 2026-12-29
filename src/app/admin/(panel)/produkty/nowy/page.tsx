import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/products/form/ProductForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { productFormContent as content } from "@/content/pl/product-form";
import { listCategoryChoices } from "@/lib/admin/product-form";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.addTitle) },
};

export default async function NewProductPage() {
  await requireAdmin(adminPaths.newProduct);
  return <ProductForm product={null} categories={await listCategoryChoices()} />;
}
