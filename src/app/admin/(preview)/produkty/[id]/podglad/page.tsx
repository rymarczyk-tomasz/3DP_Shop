import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductView } from "@/components/shop/ProductView";
import { TextLink } from "@/components/ui/TextLink";
import { adminContent } from "@/content/pl/admin";
import { productFormContent } from "@/content/pl/product-form";
import { productEditPath, productPreviewPath } from "@/lib/admin/product-paths";
import { requireAdmin } from "@/lib/auth/session";
import { getLowestInpostPrice, getShopDetails } from "@/lib/catalog/cached";
import { toCatalogProduct } from "@/lib/catalog/product-view";
import { fetchProductPreview } from "@/lib/catalog/queries";
import { productIdSchema } from "@/lib/validation/admin-products";

const { preview } = productFormContent;

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(preview.title) },
};

type ProductPreviewPageProps = { params: Promise<{ id: string }> };

// The page of a product as customers will see it, for the admin alone. The product is read from the
// database every time, so no cache ever holds a draft, and there is nothing here that could buy it.
export default async function ProductPreviewPage({ params }: ProductPreviewPageProps) {
  const id = productIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  await requireAdmin(productPreviewPath(id.data));

  const now = new Date();
  const [record, inpostPrice, { producer }] = await Promise.all([
    fetchProductPreview(id.data, now),
    getLowestInpostPrice(),
    getShopDetails(),
  ]);
  const product = record && toCatalogProduct(record, now);
  if (!product) notFound();

  return (
    <>
      <div className="bg-info-soft text-info">
        <div className="page-shell flex flex-wrap items-center justify-between gap-x-6 py-2">
          <p className="py-2 font-semibold">{preview.note}</p>
          <TextLink href={productEditPath(id.data)} className="font-semibold">
            {preview.back}
          </TextLink>
        </div>
      </div>
      <ProductView
        record={record}
        product={product}
        related={[]}
        reviews={null}
        inpostPrice={inpostPrice}
        producer={producer}
        purchase={
          <p className="rounded-option border border-dashed border-border-strong p-4 text-center text-muted">
            {preview.noPurchase}
          </p>
        }
      />
    </>
  );
}
