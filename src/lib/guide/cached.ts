import { unstable_cache } from "next/cache";
import { cacheOptions } from "@/lib/catalog/cached";
import {
  fetchArticlePage,
  fetchArticles,
  fetchCategoryArticles,
  fetchHasArticles,
} from "@/lib/guide/queries";

// Under the tag of the catalogue: an article shows products, and categories show articles.
export const getArticles = unstable_cache(fetchArticles, ["articles"], cacheOptions);
export const getHasArticles = unstable_cache(fetchHasArticles, ["has-articles"], cacheOptions);
export const getArticlePage = unstable_cache(fetchArticlePage, ["article-page"], cacheOptions);
export const getCategoryArticles = unstable_cache(
  fetchCategoryArticles,
  ["category-articles"],
  cacheOptions,
);
