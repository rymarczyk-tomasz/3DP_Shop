import { ProductAvailability } from "@/generated/prisma/enums";
import type { CatalogProduct } from "@/lib/types/catalog";

// The values appear in customer-facing URLs, so they are Polish.
export const catalogSorts = ["popularne", "cena-rosnaco", "cena-malejaco", "najnowsze"] as const;
export type CatalogSort = (typeof catalogSorts)[number];
export const defaultCatalogSort: CatalogSort = "popularne";

export const productsPerPage = 12;

function popularityRank(product: CatalogProduct): number {
  return (product.badge === "BESTSELLER" ? 2 : 0) + (product.featured ? 1 : 0);
}

const comparators: Record<CatalogSort, (a: CatalogProduct, b: CatalogProduct) => number> = {
  popularne: (a, b) => popularityRank(b) - popularityRank(a),
  "cena-rosnaco": (a, b) => a.price.gross - b.price.gross,
  "cena-malejaco": (a, b) => b.price.gross - a.price.gross,
  najnowsze: (a, b) => b.createdAt.localeCompare(a.createdAt),
};

export function sortProducts(
  products: readonly CatalogProduct[],
  sort: CatalogSort,
): CatalogProduct[] {
  return [...products].sort(
    (a, b) => comparators[sort](a, b) || a.name.localeCompare(b.name, "pl"),
  );
}

export function filterReadyProducts(products: readonly CatalogProduct[]): CatalogProduct[] {
  return products.filter(
    (product) => product.availability === ProductAvailability.READY && !product.salesPaused,
  );
}

export type PageOf<T> = { items: T[]; page: number; totalPages: number };

export function paginate<T>(items: readonly T[], page: number, perPage: number): PageOf<T> {
  return {
    items: items.slice((page - 1) * perPage, page * perPage),
    page,
    totalPages: Math.max(Math.ceil(items.length / perPage), 1),
  };
}

export type ListingQuery = { sort: CatalogSort; page: number; readyOnly: boolean };

export function buildListing(
  products: readonly CatalogProduct[],
  { sort, page, readyOnly }: ListingQuery,
): PageOf<CatalogProduct> {
  const matching = readyOnly ? filterReadyProducts(products) : products;
  return paginate(sortProducts(matching, sort), page, productsPerPage);
}

export function isDefaultListingView({ sort, readyOnly }: Omit<ListingQuery, "page">): boolean {
  return sort === defaultCatalogSort && !readyOnly;
}

export function buildListingHref(
  path: string,
  params: Record<string, string | number | undefined>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
