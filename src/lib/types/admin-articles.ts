import type { AdminActionResult } from "@/lib/types/admin";
import type { ArticleFormInput } from "@/lib/validation/article-form";

export type AdminArticleRow = {
  id: string;
  // The state on the screen, for the switch and the deletion.
  version: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  published: boolean;
  // The first publication, also of an article that is hidden now.
  publishedAt: Date | null;
  updatedAt: Date;
};

export type AdminArticleList = {
  articles: AdminArticleRow[];
  total: number;
  page: number;
  totalPages: number;
};

// A saved article opened in the form.
export type AdminArticleFormData = {
  id: string;
  version: string;
  shopPath: string;
  published: boolean;
  // Customers know the address, so a change of it leaves a redirect.
  wasPublished: boolean;
  values: ArticleFormInput;
};

export const articleActionRefusals = [
  "not_found",
  "article_changed",
  "not_ready",
  // Only from the form.
  "slug_taken",
  "slug_redirected",
  "photo_missing",
  "product_missing",
] as const;
export type ArticleActionRefusal = (typeof articleActionRefusals)[number];

export type ArticleActionResult<T = null> = Promise<AdminActionResult<T, ArticleActionRefusal>>;
