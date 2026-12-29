import { adminPaths } from "@/content/pl/admin";
import {
  productListParams as params,
  productStockSlugs,
  productVisibilitySlugs,
} from "@/content/pl/admin-products";
import { firstValue, parsePage, type SearchParams } from "@/lib/search-params";
import type { AdminProductFilter } from "@/lib/types/admin-products";
import { slugSchema } from "@/lib/validation/catalog";

const maxPhraseLength = 100;

export const productEditPath = (id: string) => `${adminPaths.products}/${encodeURIComponent(id)}`;

// ?dodano=1 and ?kopia=1 of the form, right after the product was made.
export const productOpenedParams = { added: "dodano", copied: "kopia" } as const;

// Behind the panel, so only the admin can open it.
export const productPreviewPath = (id: string) => `${productEditPath(id)}/podglad`;

function keyOf<K extends string>(slugs: Record<K, string>, value: unknown): K | undefined {
  return (Object.keys(slugs) as K[]).find((key) => slugs[key] === value);
}

// The whole state of the list is in the address, the phrase too: unlike the search of orders it
// names a product, not a person, and "back" from a product returns to the same list.
export function parseProductListFilter(
  searchParams: SearchParams,
): AdminProductFilter & { page: number } {
  const value = (name: string) => firstValue(searchParams[name]);
  const category = slugSchema.safeParse(value(params.category));
  return {
    phrase: (value(params.phrase) ?? "").trim().slice(0, maxPhraseLength) || undefined,
    categorySlug: category.success ? category.data : undefined,
    stock: keyOf(productStockSlugs, value(params.stock)),
    visibility: keyOf(productVisibilitySlugs, value(params.visibility)),
    page: parsePage(value(params.page)),
  };
}

export function productsHref(filter: AdminProductFilter = {}): string {
  const { phrase, categorySlug, stock, visibility, page } = filter;
  const query = new URLSearchParams();
  if (phrase) query.set(params.phrase, phrase);
  if (categorySlug) query.set(params.category, categorySlug);
  if (stock) query.set(params.stock, productStockSlugs[stock]);
  if (visibility) query.set(params.visibility, productVisibilitySlugs[visibility]);
  if (page && page > 1) query.set(params.page, String(page));
  return query.size > 0 ? `${adminPaths.products}?${query}` : adminPaths.products;
}
