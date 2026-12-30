import { Bookmark, Info, RotateCcw, Truck } from "lucide-react";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { DispatchTime } from "@/components/shop/DispatchTime";
import { FaqSection } from "@/components/shop/FaqSection";
import { ProductGallery } from "@/components/shop/ProductGallery";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { CurrentPrice, OmnibusNote, RegularPrice } from "@/components/shop/ProductPrice";
import { ProductSafety } from "@/components/shop/ProductSafety";
import { RichTextView } from "@/components/shop/RichText";
import { ProductReviewsSection, reviewsAnchor } from "@/components/reviews/ProductReviewsSection";
import { ProductBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Stars } from "@/components/ui/Stars";
import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import { TextLink } from "@/components/ui/TextLink";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent } from "@/content/pl/legal";
import { reviewsContent } from "@/content/pl/reviews";
import { categoryPath, productPath } from "@/lib/catalog/navigation";
import { formatPLN } from "@/lib/money";
import type { ProducerDetails } from "@/lib/settings/shop-details";
import type { CatalogProduct, ProductPageRecord } from "@/lib/types/catalog";
import type { ProductReviews } from "@/lib/types/reviews";

const { product: content } = catalogContent;

type ProductViewProps = {
  record: ProductPageRecord;
  // The same product with its price of this moment.
  product: CatalogProduct;
  related: readonly CatalogProduct[];
  inpostPrice: number | null;
  producer: ProducerDetails | null;
  // The buttons that buy it. A product that is paused shows a link to the contact form instead.
  purchase: ReactNode;
  // Null without an approved review, while reviews are off, and in the preview.
  reviews: ProductReviews | null;
};

// What a product page shows. Shared by the shop and by the preview in the panel.
export function ProductView({
  record,
  product,
  related,
  inpostPrice,
  producer,
  purchase,
  reviews,
}: ProductViewProps) {
  const trail = [
    { name: record.categoryName, path: categoryPath(record.categorySlug) },
    { name: record.name, path: productPath(record.slug) },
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
      <Breadcrumbs items={trail} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ProductGallery images={record.images} />
        <Card className="space-y-4 md:p-9">
          {product.badgeKind && <ProductBadge kind={product.badgeKind} />}
          <PageHeading className="leading-none">{record.name}</PageHeading>
          {reviews && (
            <a
              href={`#${reviewsAnchor}`}
              className="inline-flex min-h-tap items-center gap-2 text-accent-text underline underline-offset-4"
            >
              <Stars
                rating={reviews.average}
                label={reviewsContent.product.averageLabel(reviews.average, reviews.count)}
              />
              <span aria-hidden>{reviewsContent.product.count(reviews.count)}</span>
            </a>
          )}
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
            <TextLink href={customOrderContent.path}>{content.unavailableContact}</TextLink>
          ) : (
            purchase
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
          <SectionHeading className="mb-2">{content.description}</SectionHeading>
          <RichTextView text={record.richDescription} />
        </Card>
        {specification.length > 0 && (
          <Card>
            <SectionHeading className="mb-2">{content.specification}</SectionHeading>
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

      <ProductSafety
        producer={producer}
        warnings={record.safetyWarnings}
        info={record.safetyInfo}
      />

      <FaqSection heading={content.faq} faqs={record.faqs} />

      {reviews && <ProductReviewsSection {...reviews} />}

      {related.length > 0 && (
        <section className="mt-12">
          <SectionHeading size="page" className="mb-4">
            {content.related}
          </SectionHeading>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
