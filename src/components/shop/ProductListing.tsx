import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { JsonLd } from "@/components/shop/JsonLd";
import { ListingControls } from "@/components/shop/ListingControls";
import { Pagination } from "@/components/shop/Pagination";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { PageHeading } from "@/components/ui/Heading";
import { TextLink } from "@/components/ui/TextLink";
import { catalogContent } from "@/content/pl/catalog";
import {
  buildListingHref,
  defaultCatalogSort,
  type ListingQuery,
  type PageOf,
  productsPerPage,
} from "@/lib/catalog/listing";
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/seo/json-ld";
import type { CatalogProduct } from "@/lib/types/catalog";

const { breadcrumbs, listing: text } = catalogContent;

type ProductListingProps = {
  path: string;
  heading: string;
  description: string | null;
  listing: PageOf<CatalogProduct>;
  query: ListingQuery;
  // Below the products, such as the FAQ of a category.
  children?: ReactNode;
};

// A page with a list of products: a category or the whole shop (/sklep).
export function ProductListing({
  path,
  heading,
  description,
  listing,
  query,
  children,
}: ProductListingProps) {
  const { sort, readyOnly } = query;
  const hrefFor = (view: Omit<ListingQuery, "page"> & { page?: number }) =>
    buildListingHref(path, {
      sort: view.sort === defaultCatalogSort ? undefined : view.sort,
      gotowe: view.readyOnly ? "1" : undefined,
      page: view.page && view.page > 1 ? view.page : undefined,
    });
  const trail = [
    { name: breadcrumbs.home, path: "/" },
    { name: heading, path },
  ];

  return (
    <div className="page-shell py-6">
      <JsonLd data={breadcrumbJsonLd(trail)} />
      {listing.items.length > 0 && (
        <JsonLd data={itemListJsonLd(listing.items, (listing.page - 1) * productsPerPage + 1)} />
      )}
      <Breadcrumbs items={trail} />
      <PageHeading>{heading}</PageHeading>
      {description && (
        <p className="mt-2 mb-6 max-w-3xl whitespace-pre-line text-muted">{description}</p>
      )}
      <ListingControls sort={sort} readyOnly={readyOnly} hrefFor={hrefFor} />
      {listing.items.length > 0 ? (
        <ProductGrid products={listing.items} headingLevel="h2" preloadCount={2} />
      ) : (
        <p className="text-muted">
          {readyOnly ? (
            <>
              {text.empty} <TextLink href={path}>{text.showAll}</TextLink>
            </>
          ) : (
            text.nothingYet
          )}
        </p>
      )}
      <Pagination
        page={listing.page}
        totalPages={listing.totalPages}
        hrefFor={(page) => hrefFor({ sort, readyOnly, page })}
      />
      {children}
    </div>
  );
}
