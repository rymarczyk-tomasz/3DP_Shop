import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { FaqSection } from "@/components/shop/FaqSection";
import { JsonLd } from "@/components/shop/JsonLd";
import { isDefaultListingView, ListingControls } from "@/components/shop/ListingControls";
import { Pagination } from "@/components/shop/Pagination";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import { catalogContent } from "@/content/pl/catalog";
import { getCategoryPage } from "@/lib/catalog/cached";
import {
  buildListingHref,
  type CatalogSort,
  defaultCatalogSort,
  filterReadyProducts,
  paginate,
  productsPerPage,
  sortProducts,
} from "@/lib/catalog/listing";
import { requireFound } from "@/lib/catalog/lookup";
import { toCatalogProducts } from "@/lib/catalog/product-view";
import type { SearchParams } from "@/lib/search-params";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/seo/json-ld";
import { buildCategoryMetadata } from "@/lib/seo/metadata";
import type { CategoryPageRecord, PageLookup } from "@/lib/types/catalog";
import { parseCatalogQuery, slugSchema } from "@/lib/validation/catalog";

const { breadcrumbs, listing } = catalogContent;

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
};

async function findCategory(slug: string): Promise<PageLookup<CategoryPageRecord>> {
  return slugSchema.safeParse(slug).success ? getCategoryPage(slug) : { kind: "missing" };
}

// Redirects and 404s belong to the page, so metadata only describes a category that exists.
export async function generateMetadata({
  params,
  searchParams,
}: CategoryPageProps): Promise<Metadata> {
  const lookup = await findCategory((await params).slug);
  if (lookup.kind !== "found") {
    return {};
  }

  const { sort, page, readyOnly } = parseCatalogQuery(await searchParams);
  return buildCategoryMetadata(lookup.page, {
    page,
    isFiltered: !isDefaultListingView(sort, readyOnly),
  });
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const category = requireFound(await findCategory((await params).slug));
  const { sort, page, readyOnly } = parseCatalogQuery(await searchParams);

  const products = toCatalogProducts(category.products, new Date());
  const visible = sortProducts(readyOnly ? filterReadyProducts(products) : products, sort);
  const listingPage = paginate(visible, page, productsPerPage);
  if (page > listingPage.totalPages) {
    notFound();
  }

  const basePath = `/kategoria/${category.slug}`;
  const hrefFor = (view: { sort: CatalogSort; readyOnly: boolean; page?: number }) =>
    buildListingHref(basePath, {
      sort: view.sort === defaultCatalogSort ? undefined : view.sort,
      gotowe: view.readyOnly ? "1" : undefined,
      page: view.page && view.page > 1 ? view.page : undefined,
    });
  const trail = [
    { name: breadcrumbs.home, path: "/" },
    { name: category.name, path: basePath },
  ];

  return (
    <div className="page-shell py-6">
      <JsonLd data={breadcrumbJsonLd(trail)} />
      {category.faqs.length > 0 && <JsonLd data={faqJsonLd(category.faqs)} />}
      <Breadcrumbs items={trail} />
      <PageHeading>{category.name}</PageHeading>
      {category.description && (
        <p className="mt-2 mb-6 max-w-3xl text-muted">{category.description}</p>
      )}
      <ListingControls sort={sort} readyOnly={readyOnly} hrefFor={hrefFor} />
      {listingPage.items.length > 0 ? (
        <ProductGrid products={listingPage.items} headingLevel="h2" preloadCount={2} />
      ) : (
        <p className="text-muted">
          {listing.empty}{" "}
          <Link href={basePath} className="text-accent-text underline">
            {listing.showAll}
          </Link>
        </p>
      )}
      <Pagination
        page={listingPage.page}
        totalPages={listingPage.totalPages}
        hrefFor={(number) => hrefFor({ sort, readyOnly, page: number })}
      />
      {category.longDescription && (
        <section className="mt-12 max-w-3xl">
          <SectionHeading size="page" className="mb-2">
            {listing.moreHeading}
          </SectionHeading>
          <p className="text-muted">{category.longDescription}</p>
        </section>
      )}
      <FaqSection heading={listing.faqHeading} faqs={category.faqs} />
    </div>
  );
}
