import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), ...cache }));

import { Prisma } from "@/generated/prisma/client";
import { GET as getMedia } from "@/app/media/[folder]/[file]/route";
import {
  createArticle,
  deleteArticle,
  setArticlePublished,
  updateArticle,
} from "@/lib/admin/article-actions";
import { getAdminArticle, listAdminArticles } from "@/lib/admin/articles";
import * as passwordCheck from "@/lib/auth/password-check";
import { fetchSitemapEntries } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { buildFeed } from "@/lib/guide/feed";
import {
  fetchArticlePage,
  fetchArticles,
  fetchCategoryArticles,
  fetchHasArticles,
} from "@/lib/guide/queries";
import { removeUnusedMedia, storeImage, unusedMediaMs } from "@/lib/media/media-files";
import { readShareImage } from "@/lib/media/share-image";
import { mediaKeyOf } from "@/lib/media/media-url";
import { getStorage, type PublicMediaFolder } from "@/lib/storage";
import type { ArticleFormInput } from "@/lib/validation/article-form";
import { guideDrafts } from "../../prisma/guide-drafts";
import { seedGuideDrafts } from "../../prisma/seed-guide";
import { articleBody, articleInput, heading, paragraph, photo } from "../helpers/article-form";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

const prefix = "admin-articles-test";
const domain = "admin-articles.example.com";
const ip = "203.0.113.91";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let adminWithout2fa: { cookie: string };
let customer: { cookie: string };
let productId: string;
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

const path = (slug: string) => `/poradnik/${slug}`;
const seedMarker = { key: "seededGuideDrafts" };

async function removeFixtures() {
  // Every article: the drafts of the seed come back with the next one.
  await db.article.deleteMany();
  await db.storeSetting.deleteMany({ where: seedMarker });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
  await db.redirect.deleteMany({ where: { fromPath: { startsWith: "/poradnik/" } } });
  await db.mediaFile.deleteMany();
  if (admin) await db.auditLog.deleteMany({ where: { actorId: admin.userId } });
  await removeUsers(`@${domain}`);
}

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};

beforeAll(async () => {
  await removeFixtures();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  adminWithout2fa = await signedInAdmin({ twoFactor: false });
  customer = await signedInCustomer();
  const product = await db.product.create({
    data: {
      slug: `${prefix}-produkt`,
      sku: prefix,
      name: "Uchwyt",
      description: "Opis.",
      priceGross: 5000,
      status: "ACTIVE",
      category: { create: { slug: prefix, name: "Kategoria" } },
    },
  });
  productId = product.id;
});
afterAll(removeFixtures);

beforeEach(async () => {
  vi.restoreAllMocks();
  cache.updateTag.mockClear();
  cache.refresh.mockClear();
  await db.article.deleteMany();
  await db.redirect.deleteMany({ where: { fromPath: { startsWith: "/poradnik/" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  actAs(admin.cookie);
});

let counter = 0;
const input = (changes: Partial<ArticleFormInput> = {}) =>
  articleInput({ slug: `${prefix}-${++counter}`, ...changes });

async function create(changes: Partial<ArticleFormInput> = {}) {
  const article = input(changes);
  const result = await createArticle({ article });
  if (!result.ok) throw new Error(`not created: ${result.error}`);
  return { id: result.data.articleId, slug: article.slug };
}

async function open(id: string) {
  const article = await getAdminArticle(id);
  if (!article) throw new Error("no such article");
  return article;
}

// Opens the form, changes some fields and saves, the way the panel does.
async function edit(id: string, changes: Partial<ArticleFormInput>) {
  const { version, values } = await open(id);
  return updateArticle({ articleId: id, version, article: { ...values, ...changes } });
}

const publish = async (id: string, published = true) =>
  setArticlePublished({ articleId: id, version: (await open(id)).version, published });
const remove = async (id: string) =>
  deleteArticle({ articleId: id, version: (await open(id)).version });

const redirects = async () =>
  Object.fromEntries(
    (await db.redirect.findMany({ where: { fromPath: { startsWith: "/poradnik/" } } })).map(
      ({ fromPath, toPath }) => [fromPath, toPath],
    ),
  );

const newPhoto = async (folder: PublicMediaFolder = "articles") => {
  const bytes = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#2288ee" },
  })
    .jpeg()
    .toBuffer();
  return (await storeImage(bytes, folder, { actorId: admin.userId, ip })).url;
};

const refused = (error: string) => ({ ok: false, error });

const sitemapPaths = async () => (await fetchSitemapEntries()).map((entry) => entry.path);

// Everywhere a customer or a search engine could meet an article.
async function placesOf(id: string, slug: string): Promise<string[]> {
  const has = (articles: { id: string }[]) => articles.some((article) => article.id === id);
  const articles = await fetchArticles();
  const others = await Promise.all(articles.map((article) => fetchArticlePage(article.slug)));
  const places: Record<string, boolean> = {
    page: (await fetchArticlePage(slug)).kind === "found",
    list: has(articles),
    category: has(await fetchCategoryArticles(prefix)),
    feed: buildFeed(articles).includes(path(slug)),
    sitemap: (await sitemapPaths()).includes(path(slug)),
    similar: others.some((other) => other.kind === "found" && has(other.page.similar)),
  };
  return Object.keys(places).filter((place) => places[place]);
}

const everywhere = ["page", "list", "category", "feed", "sitemap", "similar"];

describe("the actions of the guide", () => {
  it("are only for an admin with 2FA", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    cache.updateTag.mockClear();
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      for (const call of [
        () => createArticle({ article: input() }),
        () => updateArticle({ articleId: id, version, article: values }),
        () => setArticlePublished({ articleId: id, version, published: true }),
        () => deleteArticle({ articleId: id, version }),
      ]) {
        await expect(call()).resolves.toEqual(refused("unauthorized"));
      }
    }
    expect(cache.updateTag).not.toHaveBeenCalled();
    expect(await db.article.count()).toBe(1);
    await expect(open(id)).resolves.toMatchObject({ version, published: false });
  });

  it("refuse input outside the schema", async () => {
    const { id } = await create();
    const invalid = refused("invalid_input");
    await expect(createArticle({ article: { ...input(), name: "" } })).resolves.toEqual(invalid);
    await expect(setArticlePublished({ articleId: id, published: true })).resolves.toEqual(invalid);
    await expect(deleteArticle({ articleId: id })).resolves.toEqual(invalid);
  });

  it("refuse work on a version saved since the page was opened", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    await expect(edit(id, { name: "Nowszy tytuł" })).resolves.toMatchObject({ ok: true });
    const changed = refused("article_changed");
    await expect(updateArticle({ articleId: id, version, article: values })).resolves.toEqual(
      changed,
    );
    await expect(setArticlePublished({ articleId: id, version, published: true })).resolves.toEqual(
      changed,
    );
    await expect(deleteArticle({ articleId: id, version })).resolves.toEqual(changed);
    await expect(open(id)).resolves.toMatchObject({ values: { name: "Nowszy tytuł" } });
  });
});

describe("a draft", () => {
  it("is nowhere in the shop until it is published, and leaves again when hidden", async () => {
    await create({ published: true, name: "Sąsiad" });
    const { id, slug } = await create({ productIds: [productId] });
    expect(await placesOf(id, slug)).toEqual([]);

    await expect(publish(id)).resolves.toMatchObject({ ok: true, data: { changed: true } });
    expect(await placesOf(id, slug)).toEqual(everywhere);
    expect(cache.updateTag).toHaveBeenCalledWith("catalog");

    await expect(publish(id, false)).resolves.toMatchObject({ ok: true });
    expect(await placesOf(id, slug)).toEqual([]);
  });

  it("keeps the whole guide out of the shop while it is the only one", async () => {
    await create();
    expect(await fetchHasArticles()).toBe(false);
    expect(await sitemapPaths()).not.toContain("/poradnik");
    await create({ published: true });
    expect(await fetchHasArticles()).toBe(true);
    expect(await sitemapPaths()).toContain("/poradnik");
  });

  it("is not published from the list with a note to the owner or without a text", async () => {
    const note = await create({ body: articleBody(paragraph("TODO(owner): sprawdź przepis")) });
    const empty = await create({ body: null });
    const lead = await create({ lead: "TODO" });
    for (const { id, slug } of [note, empty, lead]) {
      await expect(publish(id)).resolves.toEqual(refused("not_ready"));
      expect(await placesOf(id, slug)).toEqual([]);
    }
  });

  it("moves without a redirect, because nobody knows its address", async () => {
    const { id, slug } = await create();
    await expect(edit(id, { slug: `${slug}-nowy` })).resolves.toMatchObject({ ok: true });
    await expect(remove(id)).resolves.toMatchObject({ ok: true });
    expect(await redirects()).toEqual({});
  });
});

describe("an article stored as plain text only", () => {
  it("opens and saves without losing the text", async () => {
    const { id } = await create();
    await db.article.update({
      where: { id },
      data: { body: "Stara treść.", bodyRich: Prisma.DbNull },
    });
    await expect(edit(id, { name: "Nowy tytuł" })).resolves.toMatchObject({ ok: true });
    await expect(db.article.findUnique({ where: { id } })).resolves.toMatchObject({
      title: "Nowy tytuł",
      body: "Stara treść.",
      bodyRich: articleBody(paragraph("Stara treść.")),
    });
  });
});

describe("a published article", () => {
  it("shows what the form holds", async () => {
    const cover = await newPhoto();
    const inside = await newPhoto();
    const body = articleBody(heading(2, "Szafa"), paragraph("Treść."), photo(inside));
    const { id, slug } = await create({
      name: "Porządek",
      body,
      coverUrl: cover,
      coverAlt: "Szafa",
      author: "Jan",
      topics: "Szafa, Druk 3D",
      productIds: [productId],
      published: true,
      seoTitle: "Tytuł",
    });
    const lookup = await fetchArticlePage(slug);
    expect(lookup).toMatchObject({
      kind: "found",
      page: {
        id,
        title: "Porządek",
        body,
        cover: { url: cover, alt: "Szafa" },
        author: "Jan",
        topics: ["Szafa", "Druk 3D"],
        products: [{ id: productId }],
        seoTitle: "Tytuł",
        seoDescription: null,
      },
    });
    await expect(open(id)).resolves.toMatchObject({
      wasPublished: true,
      values: { topics: "Szafa, Druk 3D", productIds: [productId], published: true },
    });
  });

  it("keeps the date of its first publication", async () => {
    const { id, slug } = await create({ published: true });
    const first = new Date("2026-03-01T10:00:00Z");
    await db.article.update({ where: { id }, data: { publishedAt: first } });
    await publish(id, false);
    await publish(id);
    await edit(id, { lead: "Inny wstęp." });
    await expect(fetchArticlePage(slug)).resolves.toMatchObject({
      page: { publishedAt: first.toISOString(), lead: "Inny wstęp." },
    });
  });

  it("does not show a product customers cannot see", async () => {
    const { slug } = await create({ published: true, productIds: [productId] });
    const productsShown = async () => {
      const lookup = await fetchArticlePage(slug);
      return lookup.kind === "found" ? lookup.page.products.length : null;
    };
    expect(await productsShown()).toBe(1);
    await db.product.update({ where: { id: productId }, data: { status: "HIDDEN" } });
    expect(await productsShown()).toBe(0);
    expect(await fetchCategoryArticles(prefix)).toEqual([]);
    await db.product.update({ where: { id: productId }, data: { status: "ACTIVE" } });
  });

  it("leaves its old addresses behind, all the way to the guide when it is deleted", async () => {
    const { id, slug } = await create({ published: true });
    await expect(edit(id, { slug: `${slug}-b` })).resolves.toMatchObject({ ok: true });
    await expect(edit(id, { slug: `${slug}-c` })).resolves.toMatchObject({ ok: true });
    expect(await redirects()).toEqual({
      [path(slug)]: path(`${slug}-c`),
      [path(`${slug}-b`)]: path(`${slug}-c`),
    });
    await expect(createArticle({ article: input({ slug }) })).resolves.toEqual(
      refused("slug_redirected"),
    );
    await expect(createArticle({ article: input({ slug: `${slug}-c` }) })).resolves.toEqual(
      refused("slug_taken"),
    );
    await expect(remove(id)).resolves.toMatchObject({ ok: true });
    expect(Object.values(await redirects())).toEqual(["/poradnik", "/poradnik", "/poradnik"]);
    await expect(fetchArticlePage(slug)).resolves.toEqual({ kind: "moved", toPath: "/poradnik" });
  });

  it("does not give away the new address while it is hidden", async () => {
    const { id, slug } = await create({ published: true });
    await publish(id, false);
    await edit(id, { slug: `${slug}-roboczy` });
    await expect(fetchArticlePage(slug)).resolves.toEqual({ kind: "missing" });
    await publish(id);
    await expect(fetchArticlePage(slug)).resolves.toEqual({
      kind: "moved",
      toPath: path(`${slug}-roboczy`),
    });
  });

  it("is written to the audit log without its text", async () => {
    const { id } = await create({ published: true });
    await edit(id, { lead: "Tajny wstęp" });
    await publish(id, false);
    await remove(id);
    const entries = await db.auditLog.findMany({
      where: { entityType: "Article", entityId: id },
      orderBy: { createdAt: "asc" },
    });
    expect(entries.map(({ action }) => action)).toEqual([
      "article.create",
      "article.update",
      "article.publish",
      "article.delete",
    ]);
    expect(JSON.stringify(entries)).toContain('"changedTexts":["lead"]');
    expect(JSON.stringify(entries)).not.toContain("Tajny wstęp");
  });
});

describe("the photos and products of an article", () => {
  it("have to exist, and the photos to belong to the guide", async () => {
    const gone = await newPhoto();
    await db.mediaFile.deleteMany({ where: { key: mediaKeyOf(gone)! } });
    const foreign = await newPhoto("products");
    for (const changes of [
      { coverUrl: gone, coverAlt: "x" },
      { coverUrl: foreign, coverAlt: "x" },
      { body: articleBody(photo(gone)) },
    ]) {
      await expect(createArticle({ article: input(changes) })).resolves.toEqual(
        refused("photo_missing"),
      );
    }
    await expect(createArticle({ article: input({ productIds: ["nie-ma"] }) })).resolves.toEqual(
      refused("product_missing"),
    );
    expect(await db.article.count()).toBe(0);
  });

  it("stay while they are used and go away with their share copy afterwards", async () => {
    const cover = await newPhoto();
    const inside = await newPhoto();
    const { id } = await create({
      coverUrl: cover,
      coverAlt: "Szafa",
      body: articleBody(paragraph("Treść."), photo(inside)),
    });
    const file = mediaKeyOf(cover)!.split("/")[1]!;
    const share = await getMedia(new Request("http://localhost"), {
      params: Promise.resolve({ folder: "share", file }),
    });
    expect(share.status).toBe(200);
    const size = await sharp(Buffer.from(await share.arrayBuffer())).metadata();
    expect([size.width, size.height]).toEqual([1200, 630]);

    const later = new Date(Date.now() + 2 * unusedMediaMs);
    const keys = [cover, inside].map((url) => mediaKeyOf(url)!);
    const files = () => db.mediaFile.count({ where: { key: { in: keys } } });
    await removeUnusedMedia(later);
    expect(await files()).toBe(2);

    await edit(id, { body: articleBody(paragraph("Treść.")) });
    await removeUnusedMedia(later);
    expect(await files()).toBe(1);
    await edit(id, { coverUrl: "", coverAlt: "" });
    await removeUnusedMedia(later);
    expect(await files()).toBe(0);
    const storage = await getStorage();
    expect(await storage.get(`share/${file}`)).toBeNull();
    const missing = await getMedia(new Request("http://localhost"), {
      params: Promise.resolve({ folder: "share", file }),
    });
    expect(missing.status).toBe(404);
  });
});

describe("a share copy made while its photo is being removed", () => {
  it("does not stay behind", async () => {
    const key = mediaKeyOf(await newPhoto())!;
    const file = key.split("/")[1]!;
    const storage = await getStorage();
    const put = vi.spyOn(storage, "put").mockImplementationOnce(async (shareKey, data) => {
      put.mockRestore();
      // The job marks the photo and removes both files just before the copy is written.
      await db.mediaFile.update({ where: { key }, data: { deletingAt: new Date() } });
      await storage.remove(shareKey);
      await storage.put(shareKey, data);
    });
    expect(await readShareImage(file)).toBeNull();
    expect(await storage.get(`share/${file}`)).toBeNull();
  });
});

describe("the drafts of the seed", () => {
  it("are added once by two seeds at the same time", async () => {
    await db.storeSetting.deleteMany({ where: seedMarker });
    const added = await Promise.all([seedGuideDrafts(), seedGuideDrafts()]);
    expect(added.toSorted((a, b) => a - b)).toEqual([0, guideDrafts.length]);
    expect(await db.article.count()).toBe(guideDrafts.length);
  });

  it("are added once, unpublished, and never touch what the owner did", async () => {
    await db.storeSetting.deleteMany({ where: seedMarker });
    expect(await seedGuideDrafts()).toBe(guideDrafts.length);
    const { articles, total } = await listAdminArticles(1);
    expect(total).toBe(guideDrafts.length);
    expect(articles.every(({ published, publishedAt }) => !published && !publishedAt)).toBe(true);
    expect(await fetchArticles()).toEqual([]);

    const [edited, renamed, deleted, ...rest] = articles;
    await edit(edited!.id, { name: "Mój tytuł", body: articleBody(paragraph("Moja treść.")) });
    await edit(renamed!.id, { slug: `${prefix}-inny-adres` });
    await remove(deleted!.id);
    await expect(publish(rest[0]!.id)).resolves.toEqual(refused("not_ready"));

    const before = await db.article.findMany({ orderBy: { id: "asc" } });
    expect(await seedGuideDrafts()).toBe(0);
    expect(await db.article.findMany({ orderBy: { id: "asc" } })).toEqual(before);
  });

  it("leave an article that already has the address alone", async () => {
    await db.storeSetting.deleteMany({ where: seedMarker });
    const { slug } = guideDrafts[0]!;
    const { id } = await create({ slug, name: "Własny" });
    const moved = path(guideDrafts[1]!.slug);
    await db.redirect.create({ data: { fromPath: moved, toPath: "/poradnik" } });
    expect(await seedGuideDrafts()).toBe(guideDrafts.length - 2);
    await expect(fetchArticlePage(guideDrafts[1]!.slug)).resolves.toMatchObject({ kind: "moved" });
    await expect(open(id)).resolves.toMatchObject({ values: { name: "Własny" } });
  });
});
