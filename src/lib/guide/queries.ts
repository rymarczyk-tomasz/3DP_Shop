import type { Prisma } from "@/generated/prisma/client";
import { findRedirect, productSelect, publicProduct, toProductRecord } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { articlePath, guidePath } from "@/lib/guide/paths";
import { similarTo } from "@/lib/guide/similar";
import { richTextOf } from "@/lib/rich-text/clean";
import type { PageLookup } from "@/lib/types/catalog";
import type { ArticlePageRecord, ArticleSummary } from "@/lib/types/guide";

// What customers see of the guide. Every query here asks for published articles only.

const isPublished = { published: true } satisfies Prisma.ArticleWhereInput;

const newestFirst = [
  { publishedAt: "desc" },
  { id: "asc" },
] satisfies Prisma.ArticleOrderByWithRelationInput[];

const summarySelect = {
  id: true,
  slug: true,
  title: true,
  lead: true,
  coverUrl: true,
  coverAlt: true,
  tags: true,
  publishedAt: true,
  createdAt: true,
} satisfies Prisma.ArticleSelect;

type SummaryRow = Prisma.ArticleGetPayload<{ select: typeof summarySelect }>;

const toSummary = (row: SummaryRow): ArticleSummary => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  lead: row.lead,
  cover: row.coverUrl ? { url: row.coverUrl, alt: row.coverAlt ?? row.title } : null,
  topics: row.tags,
  publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
});

export async function fetchArticles(): Promise<ArticleSummary[]> {
  const rows = await db.article.findMany({
    where: isPublished,
    orderBy: newestFirst,
    select: summarySelect,
  });
  return rows.map(toSummary);
}

// For the link in the footer of every page.
export async function fetchHasArticles(): Promise<boolean> {
  return (await db.article.findFirst({ where: isPublished, select: { id: true } })) !== null;
}

const categoryArticlesLimit = 3;

// Articles about the products of a category.
export async function fetchCategoryArticles(categorySlug: string): Promise<ArticleSummary[]> {
  const rows = await db.article.findMany({
    where: {
      ...isPublished,
      products: { some: { ...publicProduct, category: { slug: categorySlug } } },
    },
    orderBy: newestFirst,
    take: categoryArticlesLimit,
    select: summarySelect,
  });
  return rows.map(toSummary);
}

// The new address of an article that is hidden now is not for customers, and nothing is there.
async function findArticleRedirect(slug: string): Promise<PageLookup<never>> {
  const redirect = await findRedirect(articlePath(slug));
  if (redirect.kind !== "moved" || redirect.toPath === guidePath) return redirect;
  const target = await db.article.findFirst({
    where: { ...isPublished, slug: redirect.toPath.slice(articlePath("").length) },
    select: { id: true },
  });
  return target ? redirect : { kind: "missing" };
}

export async function fetchArticlePage(slug: string): Promise<PageLookup<ArticlePageRecord>> {
  const row = await db.article.findUnique({
    where: { slug },
    include: {
      products: { where: publicProduct, orderBy: { name: "asc" }, select: productSelect },
    },
  });
  if (!row) return findArticleRedirect(slug);
  if (!row.published) return { kind: "missing" };

  const others = await db.article.findMany({
    where: { ...isPublished, id: { not: row.id } },
    orderBy: newestFirst,
    select: { ...summarySelect, products: { where: publicProduct, select: { id: true } } },
  });
  const similar = similarTo(
    { id: row.id, topics: row.tags, productIds: row.products.map(({ id }) => id) },
    others.map((other) => ({
      id: other.id,
      topics: other.tags,
      productIds: other.products.map(({ id }) => id),
      article: toSummary(other),
    })),
  );

  const summary = toSummary(row);
  const updatedAt = row.updatedAt.toISOString();
  return {
    kind: "found",
    page: {
      ...summary,
      body: richTextOf(row.bodyRich, row.body, "article"),
      author: row.author,
      // Prisma takes the two times of a first publication one after the other.
      updatedAt: updatedAt > summary.publishedAt ? updatedAt : summary.publishedAt,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      products: row.products.map(toProductRecord),
      similar: similar.map(({ article }) => article),
    },
  };
}
