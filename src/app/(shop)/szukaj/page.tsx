import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pagination } from "@/components/shop/Pagination";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { SearchForm } from "@/components/shop/SearchForm";
import { catalogContent } from "@/content/pl/catalog";
import { layoutContent } from "@/content/pl/layout";
import { buildListingHref, paginate, productsPerPage } from "@/lib/catalog/listing";
import { toCatalogProducts } from "@/lib/catalog/product-view";
import { fetchSearchResults } from "@/lib/catalog/queries";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { parseSearchQuery, type RawSearchParams } from "@/lib/validation/catalog";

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
  searchParams: Promise<RawSearchParams>;
}) {
  const { q, page } = parseSearchQuery(await searchParams);
  const products = toCatalogProducts(await fetchSearchResults(q), new Date());
  const results = paginate(products, page, productsPerPage);
  if (page > results.totalPages) {
    notFound();
  }

  return (
    <div className="page-shell py-6">
      <h1 className="mb-4 font-display text-[32px] uppercase md:text-5xl">
        {q ? search.resultsHeading(q) : search.heading}
      </h1>
      <div className="mb-6 max-w-xl">
        <SearchForm query={q} />
      </div>
      {!q && <p className="text-muted">{search.hint}</p>}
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
      {q && products.length === 0 && (
        <div role="status">
          <p className="text-muted">{search.empty}</p>
          <ul className="mt-2">
            {layoutContent.footer.shop.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-tap items-center text-accent-text underline"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
