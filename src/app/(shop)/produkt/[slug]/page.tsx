import { Bookmark, Info, RotateCcw, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { DispatchTime } from "@/components/shop/DispatchTime";
import { FaqSection } from "@/components/shop/FaqSection";
import { JsonLd } from "@/components/shop/JsonLd";
import { ProductGallery } from "@/components/shop/ProductGallery";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { CurrentPrice, OmnibusNote, RegularPrice } from "@/components/shop/ProductPrice";
import { PurchasePanel } from "@/components/shop/PurchasePanel";
import { ProductBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent } from "@/content/pl/legal";
import { getLowestInpostPrice, getProductPage } from "@/lib/catalog/cached";
import { requireFound } from "@/lib/catalog/lookup";
import { toCatalogProduct, toCatalogProducts } from "@/lib/catalog/product-view";
import { formatPLN } from "@/lib/money";
import { breadcrumbJsonLd, faqJsonLd, productJsonLd } from "@/lib/seo/json-ld";
import { buildProductMetadata } from "@/lib/seo/metadata";
import type { PageLookup, ProductPageRecord } from "@/lib/types/catalog";
import { slugSchema } from "@/lib/validation/catalog";

const { breadcrumbs, product: content } = catalogContent;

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

// Redirects and 404s belong to the page, so metadata only describes a product that exists.
export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const lookup = await findProduct((await params).slug);
  return lookup.kind === "found" ? buildProductMetadata(lookup.page) : {};
}

export default async function ProductPage({ params }: ProductPageProps) {
  const record = requireFound(await findProduct((await params).slug));
  const inpostPrice = await getLowestInpostPrice();

  const now = new Date();
  const product = toCatalogProduct(record, now);
  if (!product) {
    notFound();
  }

  const related = toCatalogProducts(record.related, now);
  const trail = [
    { name: breadcrumbs.home, path: "/" },
    { name: record.categoryName, path: `/kategoria/${record.categorySlug}` },
    { name: record.name, path: `/produkt/${record.slug}` },
  ];
  const specification = [
    { label: content.specLabels.material, value: record.material },
    { label: content.specLabels.color, value: record.color },
    { label: content.specLabels.mounting, value: record.mounting },
    { label: content.specLabels.dimensions, value: record.dimensions },
    {
      label: content.specLabels.weight,
      value: record.weightGrams ? content.weight(record.weightGrams) : null,
    },
  ].filter((row) => row.value);

  return (
    <div className="page-shell py-6">
      <JsonLd data={productJsonLd({ ...record, price: product.price })} />
      <JsonLd data={breadcrumbJsonLd(trail)} />
      {record.faqs.length > 0 && <JsonLd data={faqJsonLd(record.faqs)} />}
      <Breadcrumbs items={trail} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ProductGallery images={record.images} />
        <Card className="space-y-4 md:p-9">
          {product.badgeKind && <ProductBadge kind={product.badgeKind} />}
          <h1 className="font-display text-[32px] leading-none uppercase md:text-5xl">
            {record.name}
          </h1>
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <CurrentPrice price={product.price} size="product" />
              <RegularPrice price={product.price} className="text-lg" />
            </div>
            <OmnibusNote price={product.price} className="mt-1 text-sm" />
          </div>
          <DispatchTime
            availability={record.availability}
            dispatchDays={product.dispatchDays}
            salesPaused={record.salesPaused}
          />
          {record.fitsText && (
            <p className="flex items-start gap-3 rounded-option bg-bg p-4 text-sm">
              <Info aria-hidden className="size-5 shrink-0 text-accent-text" />
              <span>
                <strong>{content.fits}</strong>{" "}
                <span className="text-muted">{record.fitsText}</span>
              </span>
            </p>
          )}
          {record.salesPaused ? (
            <Link
              href={customOrderContent.path}
              className="inline-flex min-h-tap items-center text-accent-text underline"
            >
              {content.unavailableContact}
            </Link>
          ) : (
            <PurchasePanel productId={record.id} maxQuantity={record.maxQuantityPerOrder} />
          )}
          <ul className="grid grid-cols-3 gap-2 border-t border-border pt-4 text-center text-[13px] text-muted">
            {inpostPrice !== null && (
              <li>
                <Truck aria-hidden className="mx-auto mb-1 size-5 text-text" />
                {content.shippingFrom(formatPLN(inpostPrice))}
              </li>
            )}
            <li>
              <RotateCcw aria-hidden className="mx-auto mb-1 size-5 text-text" />
              {content.returns}
            </li>
            <li>
              <Bookmark aria-hidden className="mx-auto mb-1 size-5 text-text" />
              {content.invoice}
            </li>
          </ul>
        </Card>
      </div>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-2 font-display text-[28px] uppercase">{content.description}</h2>
          <p className="whitespace-pre-line text-muted">{record.description}</p>
        </Card>
        {specification.length > 0 && (
          <Card>
            <h2 className="mb-2 font-display text-[28px] uppercase">{content.specification}</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              {specification.map((row) => (
                <div key={row.label} className="contents">
                  <dt className="text-muted">{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
      </div>

      <FaqSection heading={content.faq} faqs={record.faqs} />

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 font-display text-[28px] uppercase md:text-4xl">{content.related}</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
