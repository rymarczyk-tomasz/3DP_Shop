import { Prisma, type Article } from "@/generated/prisma/client";
import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { changedFields, chooseSlug, isSame } from "@/lib/admin/catalog-save";
import { movePath } from "@/lib/catalog/redirects";
import { db } from "@/lib/db";
import { articlePath, guidePath } from "@/lib/guide/paths";
import { readinessGaps } from "@/lib/guide/ready";
import { lockMediaFiles } from "@/lib/media/media-files";
import { cleanRichText } from "@/lib/rich-text/clean";
import { imagesOf } from "@/lib/rich-text/outline";
import type { ArticleActionRefusal } from "@/lib/types/admin-articles";
import type { ArticleFormData } from "@/lib/validation/article-form";

// Saving, publishing and deleting the articles of the guide.

type Tx = Prisma.TransactionClient;

function refuseArticle(code: ArticleActionRefusal): never {
  throw new AdminActionError(code);
}

// Every change of any article runs one after another, because their addresses depend on each
// other. Taken before any row lock.
async function lockArticles(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('articles', 0))`;
}

// `version` is the updatedAt the admin saw. When someone saved the article since then, also with
// the switch of the list, the change is refused, so nothing is overwritten or published unseen.
async function findArticle(tx: Tx, id: string, version: string): Promise<Article> {
  const article = (await tx.article.findUnique({ where: { id } })) ?? refuseArticle("not_found");
  if (article.updatedAt.getTime() !== Date.parse(version)) refuseArticle("article_changed");
  return article;
}

function chooseArticleSlug(tx: Tx, data: ArticleFormData, own: Article | null) {
  return chooseSlug(tx, data, {
    pathOf: articlePath,
    own: own?.slug ?? null,
    fallback: "artykul",
    holderOf: async (slug) => {
      const holder = await tx.article.findUnique({ where: { slug }, select: { id: true } });
      return holder && holder.id !== own?.id ? "slug_taken" : null;
    },
  });
}

const photosOf = (coverUrl: string | null, bodyRich: unknown): string[] => {
  const body = cleanRichText(bodyRich, "article");
  return [...(coverUrl ? [coverUrl] : []), ...(body ? imagesOf(body).map(({ src }) => src) : [])];
};

// New photos have to be files of the guide. Old ones that were taken out go away in the retention
// job.
async function checkPhotos(tx: Tx, data: ArticleFormData, own: Article | null): Promise<void> {
  const saved = new Set(own ? photosOf(own.coverUrl, own.bodyRich) : []);
  const added = photosOf(data.coverUrl, data.body?.rich).filter((url) => !saved.has(url));
  if (!(await lockMediaFiles(tx, added, "articles"))) refuseArticle("photo_missing");
}

async function checkProducts(tx: Tx, ids: string[]): Promise<void> {
  const known = await tx.product.count({ where: { id: { in: ids } } });
  if (known !== ids.length) refuseArticle("product_missing");
}

// Every column the form owns, but the address.
const columnsOf = (data: ArticleFormData, publishedAt: Date | null) => ({
  title: data.name,
  lead: data.lead,
  body: data.body?.plain ?? "",
  bodyRich: (data.body?.rich ?? Prisma.DbNull) satisfies
    Prisma.InputJsonValue | typeof Prisma.DbNull,
  coverUrl: data.coverUrl,
  // Meaningless without the photo.
  coverAlt: data.coverUrl ? data.coverAlt : null,
  author: data.author,
  tags: data.topics,
  published: data.published,
  // The first publication stays, also when the article is hidden and shown again.
  publishedAt: publishedAt ?? (data.published ? new Date() : null),
  seoTitle: data.seoTitle,
  seoDescription: data.seoDescription,
});

const auditView = (article: Article, products: number) => ({
  slug: article.slug,
  published: article.published,
  cover: article.coverUrl !== null,
  products,
});

const textFields = [
  "title",
  "lead",
  "body",
  "bodyRich",
  "coverAlt",
  "author",
  "tags",
  "seoTitle",
  "seoDescription",
] as const satisfies (keyof Article)[];

const idsOf = (rows: readonly { id: string }[]) => rows.map(({ id }) => id).toSorted();

export function createArticle(
  data: ArticleFormData,
  actor: AuditActor,
): Promise<{ changed: true; articleId: string }> {
  return db.$transaction(async (tx) => {
    await lockArticles(tx);
    const slug = await chooseArticleSlug(tx, data, null);
    await checkPhotos(tx, data, null);
    await checkProducts(tx, data.productIds);
    const created = await tx.article.create({
      data: {
        ...columnsOf(data, null),
        slug,
        products: { connect: data.productIds.map((id) => ({ id })) },
      },
    });
    await recordAudit(tx, actor, {
      action: "article.create",
      entityType: "Article",
      entityId: created.id,
      after: auditView(created, data.productIds.length),
    });
    return { changed: true, articleId: created.id };
  });
}

export function updateArticle(
  articleId: string,
  version: string,
  data: ArticleFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string; slug: string }> {
  return db.$transaction(async (tx) => {
    await lockArticles(tx);
    const article = await findArticle(tx, articleId, version);
    const slug = await chooseArticleSlug(tx, data, article);
    await checkPhotos(tx, data, article);
    await checkProducts(tx, data.productIds);
    const { products } = await tx.article.findUniqueOrThrow({
      where: { id: articleId },
      select: { products: { select: { id: true } } },
    });

    const updated = await tx.article.update({
      where: { id: articleId },
      data: {
        ...columnsOf(data, article.publishedAt),
        slug,
        products: { set: data.productIds.map((id) => ({ id })) },
      },
    });
    // Nobody knows the address of an article that was never published.
    if (article.publishedAt) {
      await movePath(tx, articlePath(article.slug), articlePath(slug));
    }
    await recordAudit(tx, actor, {
      action: "article.update",
      entityType: "Article",
      entityId: articleId,
      before: auditView(article, products.length),
      after: {
        ...auditView(updated, data.productIds.length),
        productsChanged: !isSame(idsOf(products), data.productIds.toSorted()),
        // Long texts are named, not quoted.
        changedTexts: changedFields(textFields, article, updated),
      },
    });
    return { changed: true, version: updated.updatedAt.toISOString(), slug };
  });
}

// Says what the article should become, not "flip it", so a second click changes nothing.
export function setArticlePublished(
  articleId: string,
  version: string,
  published: boolean,
  actor: AuditActor,
): Promise<{ changed: boolean }> {
  return db.$transaction(async (tx) => {
    await lockArticles(tx);
    const article = await findArticle(tx, articleId, version);
    if (article.published === published) return { changed: false };
    if (published) {
      const rich = cleanRichText(article.bodyRich, "article");
      const body = rich && { rich, plain: article.body };
      const {
        title: name,
        tags: topics,
        lead,
        coverAlt,
        author,
        seoTitle,
        seoDescription,
      } = article;
      const texts = { name, topics, lead, coverAlt, author, seoTitle, seoDescription, body };
      if (readinessGaps(texts).length > 0) refuseArticle("not_ready");
    }
    await tx.article.update({
      where: { id: articleId },
      data: { published, publishedAt: article.publishedAt ?? new Date() },
    });
    await recordAudit(tx, actor, {
      action: "article.publish",
      entityType: "Article",
      entityId: articleId,
      before: { published: article.published },
      after: { published },
    });
    return { changed: true };
  });
}

// The address of an article customers could know leads to the guide from now on.
export function deleteArticle(
  articleId: string,
  version: string,
  actor: AuditActor,
): Promise<{ changed: true }> {
  return db.$transaction(async (tx) => {
    await lockArticles(tx);
    const article = await findArticle(tx, articleId, version);
    await tx.article.delete({ where: { id: articleId } });
    if (article.publishedAt) await movePath(tx, articlePath(article.slug), guidePath);
    await recordAudit(tx, actor, {
      action: "article.delete",
      entityType: "Article",
      entityId: articleId,
      before: { slug: article.slug, published: article.published },
    });
    return { changed: true };
  });
}
