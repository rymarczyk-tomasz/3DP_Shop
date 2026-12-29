import { notFound, permanentRedirect } from "next/navigation";
import { buildListing, type ListingQuery, type PageOf } from "@/lib/catalog/listing";
import { toCatalogProducts } from "@/lib/catalog/product-view";
import type { CatalogProduct, CatalogProductRecord, PageLookup } from "@/lib/types/catalog";

export function requireFound<T>(lookup: PageLookup<T>): T {
  if (lookup.kind === "moved") {
    permanentRedirect(lookup.toPath);
  }
  if (lookup.kind === "missing") {
    notFound();
  }
  return lookup.page;
}

// One page of a product list, priced for the current moment. A page past the last one is a 404.
export function requireListing(
  records: readonly CatalogProductRecord[],
  query: ListingQuery,
): PageOf<CatalogProduct> {
  const listing = buildListing(toCatalogProducts(records, new Date()), query);
  if (query.page > listing.totalPages) {
    notFound();
  }
  return listing;
}
