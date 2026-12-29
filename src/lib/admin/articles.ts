import { db } from "@/lib/db";
import { articlePath } from "@/lib/guide/paths";
import { richTextOf } from "@/lib/rich-text/clean";
import type { AdminArticleFormData, AdminArticleList } from "@/lib/types/admin-articles";

export const adminArticlesPageSize = 25;

// One page of the list, drafts included. A page past the end shows the last one.
export async function listAdminArticles(page: number): Promise<AdminArticleList> {
  const total = await db.article.count();
  const totalPages = Math.max(Math.ceil(total / adminArticlesPageSize), 1);
  const current = Math.min(page, totalPages);
  const articles = await db.article.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (current - 1) * adminArticlesPageSize,
    take: adminArticlesPageSize,
    select: {
      id: true,
      slug: true,
      title: true,
      coverUrl: true,
      published: true,
      publishedAt: true,
      updatedAt: true,
    },
  });
  return {
    articles: articles.map((article) => ({
      ...article,
      version: article.updatedAt.toISOString(),
    })),
    total,
    page: current,
    totalPages,
  };
}

export async function getAdminArticle(id: string): Promise<AdminArticleFormData | null> {
  const article = await db.article.findUnique({
    where: { id },
    include: { products: { select: { id: true } } },
  });
  if (!article) return null;
  return {
    id,
    version: article.updatedAt.toISOString(),
    shopPath: articlePath(article.slug),
    published: article.published,
    wasPublished: article.publishedAt !== null,
    values: {
      name: article.title,
      slug: article.slug,
      lead: article.lead,
      // Null for a draft without a text.
      body:
        article.bodyRich || article.body
          ? richTextOf(article.bodyRich, article.body, "article")
          : null,
      coverUrl: article.coverUrl ?? "",
      coverAlt: article.coverAlt ?? "",
      author: article.author,
      topics: article.tags.join(", "),
      productIds: article.products.map((product) => product.id),
      published: article.published,
      seoTitle: article.seoTitle ?? "",
      seoDescription: article.seoDescription ?? "",
    },
  };
}
