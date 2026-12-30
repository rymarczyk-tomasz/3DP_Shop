import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pagination } from "@/components/shop/Pagination";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { SearchForm } from "@/components/shop/SearchForm";
import { PageHeading } from "@/components/ui/Heading";
import { TextLink } from "@/components/ui/TextLink";
import { catalogContent } from "@/content/pl/catalog";
import { getCategories } from "@/lib/catalog/cached";
import { buildListingHref, paginate, productsPerPage } from "@/lib/catalog/listing";
import { categoryNavLinks, shopLinks } from "@/lib/catalog/navigation";
import { toCatalogProducts } from "@/lib/catalog/product-view";
import { fetchSearchResults } from "@/lib/catalog/queries";
import { isSearchAllowed } from "@/lib/catalog/search-limit";
import type { SearchParams } from "@/lib/search-params";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { parseSearchQuery } from "@/lib/validation/catalog";

const { search } = catalogContent;

export const metadata: Metadata = buildPageMetadata({
  title: search.metaTitle,
  description: search.metaDescription,
  path: "/szukaj",
  noindex: true,
});

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { q, page } = parseSearchQuery(await searchParams);
  const limited = q !== "" && !(await isSearchAllowed());
  const products = limited ? [] : toCatalogProducts(await fetchSearchResults(q), new Date());
  const results = paginate(products, page, productsPerPage);
  if (!limited && page > results.totalPages) {
    notFound();
  }

  const suggestions =
    q && !limited && products.length === 0
      ? shopLinks(categoryNavLinks(await getCategories()))
      : [];

  return (
    <div className="page-shell py-6">
      <PageHeading className="mb-4">{q ? search.resultsHeading(q) : search.heading}</PageHeading>
      <div className="mb-6 max-w-xl">
        <SearchForm query={q} />
      </div>
      {!q && <p className="text-muted">{search.hint}</p>}
      {limited && (
        <p className="text-muted" role="status">
          {search.limited}
        </p>
      )}
      {q && products.length > 0 && (
        <>
          <p className="mb-4 text-muted" role="status">
            {search.count(products.length)}
          </p>
          <ProductGrid products={results.items} headingLevel="h2" />
          <Pagination
            page={results.page}
            totalPages={results.totalPages}
            hrefFor={(number) =>
              buildListingHref("/szukaj", { q, page: number > 1 ? number : undefined })
            }
          />
        </>
      )}
      {suggestions.length > 0 && (
        <div role="status">
          <p className="text-muted">{search.empty}</p>
          <ul className="mt-2">
            {suggestions.map((link) => (
              <li key={link.href}>
                <TextLink href={link.href}>{link.label}</TextLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
