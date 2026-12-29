import type { CatalogImage, CatalogProductRecord } from "@/lib/types/catalog";
import type { RichText } from "@/lib/types/rich-text";

// Records stay JSON-safe, because unstable_cache returns dates as strings.

// An article on a list. Always a published one.
export type ArticleSummary = {
  id: string;
  slug: string;
  title: string;
  lead: string;
  cover: CatalogImage | null;
  topics: string[];
  publishedAt: string;
};

export type ArticlePageRecord = ArticleSummary & {
  body: RichText;
  author: string;
  updatedAt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  products: CatalogProductRecord[];
  similar: ArticleSummary[];
};
