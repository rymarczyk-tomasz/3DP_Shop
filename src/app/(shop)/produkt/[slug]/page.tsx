import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/shop/JsonLd";
import { ProductView } from "@/components/shop/ProductView";
import { PurchasePanel } from "@/components/shop/PurchasePanel";
import {
  getLowestInpostPrice,
  getProductPage,
  getProductReviews,
  getShopDetails,
} from "@/lib/catalog/cached";
import { requireFound } from "@/lib/catalog/lookup";
import { toCatalogProduct, toCatalogProducts } from "@/lib/catalog/product-view";
import { faqJsonLd, productJsonLd } from "@/lib/seo/json-ld";
import { buildProductMetadata, missingPageMetadata } from "@/lib/seo/metadata";
import type { PageLookup, ProductPageRecord } from "@/lib/types/catalog";
import { slugSchema } from "@/lib/validation/catalog";

// A safety net: the revalidate-prices job refreshes pages at price boundaries.
export const revalidate = 300;

// Pages are built on the first visit, so the build needs no database.
export function generateStaticParams() {
  return [];
}

type ProductPageProps = { params: Promise<{ slug: string }> };

async function findProduct(slug: string): Promise<PageLookup<ProductPageRecord>> {
  return slugSchema.safeParse(slug).success ? getProductPage(slug) : { kind: "missing" };
}

// Redirects and 404s belong to the page; a missing product gets the title of the 404.
export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const lookup = await findProduct((await params).slug);
  return lookup.kind === "found" ? buildProductMetadata(lookup.page) : missingPageMetadata;
}

export default async function ProductPage({ params }: ProductPageProps) {
  const record = requireFound(await findProduct((await params).slug));
  const [inpostPrice, { producer }, reviews] = await Promise.all([
    getLowestInpostPrice(),
    getShopDetails(),
    getProductReviews(record.id),
  ]);

  const now = new Date();
  const product = toCatalogProduct(record, now);
  if (!product) {
    notFound();
  }

  return (
    <>
      <JsonLd data={productJsonLd({ ...record, price: product.price, reviews })} />
      {record.faqs.length > 0 && <JsonLd data={faqJsonLd(record.faqs)} />}
      <ProductView
        record={record}
        product={product}
        related={toCatalogProducts(record.related, now)}
        inpostPrice={inpostPrice}
        producer={producer}
        reviews={reviews}
        purchase={<PurchasePanel productId={record.id} maxQuantity={record.maxQuantityPerOrder} />}
      />
    </>
  );
}
