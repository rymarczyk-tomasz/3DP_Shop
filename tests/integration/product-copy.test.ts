import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), ...cache }));

import {
  createProduct,
  deleteProduct,
  duplicateProduct,
  updateProduct,
} from "@/lib/admin/product-actions";
import { getAdminProduct } from "@/lib/admin/product-form";
import * as passwordCheck from "@/lib/auth/password-check";
import { toCatalogProduct } from "@/lib/catalog/product-view";
import { fetchProductPage, fetchProductPreview, fetchSitemapEntries } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { removeUnusedMedia, storeImage, unusedMediaMs } from "@/lib/media/media-files";
import { mediaKeyOf } from "@/lib/media/media-url";
import type { ProductFormInput } from "@/lib/validation/product-form";
import { productInput } from "../helpers/product-form";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

// Stage 14d: a copy of a product, and the preview of one that customers cannot see yet.

const prefix = "product-copy-test";
const domain = "product-copy.example.com";
const ip = "203.0.113.93";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let others: (string | undefined)[];
let categoryId = "";
let counter = 0;
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};

async function removeFixtures() {
  const inTest = { product: { category: { slug: prefix } } };
  await db.priceHistory.deleteMany({ where: inTest });
  await db.faqItem.deleteMany({ where: inTest });
  await db.product.deleteMany({ where: { category: { slug: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
  await db.auditLog.deleteMany({ where: { ip } });
  await removeUsers(`@${domain}`);
}

beforeAll(async () => {
  await removeFixtures();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  others = [
    undefined,
    (await signedInCustomer()).cookie,
    (await signedInAdmin({ twoFactor: false })).cookie,
  ];
  categoryId = (await db.category.create({ data: { slug: prefix, name: "Kopie" } })).id;
});
afterAll(removeFixtures);

beforeEach(async () => {
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  actAs(admin.cookie);
});

async function newPhoto() {
  const bytes = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#2288ee" },
  })
    .jpeg()
    .toBuffer();
  return (await storeImage(bytes, "products", { actorId: admin.userId, ip })).url;
}

async function create(changes: Partial<ProductFormInput> = {}) {
  counter += 1;
  const product = productInput({
    name: `Uchwyt ${prefix} ${counter}`,
    slug: `${prefix}-${counter}`,
    sku: `PCT-${counter}`,
    categoryId,
    status: "ACTIVE",
    ...changes,
  });
  const result = await createProduct({ product });
  if (!result.ok) throw new Error(result.error);
  return { id: result.data.productId, ...product };
}

async function copy(productId: string) {
  const result = await duplicateProduct({ productId });
  if (!result.ok) throw new Error(result.error);
  return db.product.findUniqueOrThrow({
    where: { id: result.data.productId },
    include: { images: true, faqs: true, priceHistory: true },
  });
}

describe("a copy of a product", () => {
  it("is a draft with the texts, the photos and the shipping of the original", async () => {
    const url = await newPhoto();
    const source = await create({
      photos: [{ url, alt: "Uchwyt w szafie" }],
      faqs: [{ question: "Jak zamontować?", answer: "Na wkręty." }],
      material: "PETG",
      safetyWarnings: "Trzymaj z dala od dzieci.",
      availability: "MADE_TO_ORDER",
      leadTimeDays: "7",
      weightGrams: "120",
      googleFeedExcluded: true,
    });
    const made = await copy(source.id);
    expect(made).toMatchObject({
      name: `${source.name} (kopia)`,
      slug: `uchwyt-${prefix}-${counter}-kopia`,
      sku: `${source.sku}-KOPIA`,
      status: "DRAFT",
      description: "Opis uchwytu.",
      material: "PETG",
      safetyWarnings: "Trzymaj z dala od dzieci.",
      availability: "MADE_TO_ORDER",
      leadTimeDays: 7,
      weightGrams: 120,
      priceGross: 5999,
      googleFeedExcluded: true,
      images: [{ url, alt: "Uchwyt w szafie", sortOrder: 0 }],
      faqs: [{ question: "Jak zamontować?", answer: "Na wkręty." }],
    });
    await expect(
      db.auditLog.findFirst({ where: { action: "product.duplicate", entityId: made.id } }),
    ).resolves.toMatchObject({ actorId: admin.userId, after: { copyOf: source.id, photos: 1 } });
  });

  it("starts without promotions, history, marks and texts for Google", async () => {
    const source = await create({
      sale: { enabled: true, price: "49,99", from: "", to: "" },
      featured: true,
      badge: "BESTSELLER",
      salesPaused: true,
      seoTitle: "Tytuł",
      seoDescription: "Opis",
    });
    const made = await copy(source.id);
    expect(made).toMatchObject({
      salePriceGross: null,
      saleStartsAt: null,
      saleEndsAt: null,
      featured: false,
      badge: null,
      salesPaused: false,
      seoTitle: null,
      seoDescription: null,
      publishedAt: null,
      priceHistory: [],
    });

    // Published, it has a price of its own from today and nothing earlier.
    const opened = await getAdminProduct(made.id);
    await updateProduct({
      productId: made.id,
      version: opened!.version,
      product: { ...opened!.values, name: `Nowy ${prefix} ${counter}`, status: "ACTIVE" },
    });
    const published = await db.product.findUniqueOrThrow({
      where: { id: made.id },
      include: { priceHistory: true },
    });
    // The address follows the new name.
    expect(published.slug).toBe(`nowy-${prefix}-${counter}`);
    expect(published.priceHistory).toHaveLength(1);
    expect(published.priceHistory[0]).toMatchObject({
      effectiveGross: 5999,
      validFrom: published.publishedAt,
    });
  });

  it("opens without the address made from its first name, but never drops one that was typed in", async () => {
    const source = await create();
    const slugs = async (id: string) => (await getAdminProduct(id))?.values.slug;
    await expect(slugs((await copy(source.id)).id)).resolves.toBe("");
    await expect(slugs((await copy(source.id)).id)).resolves.toBe("");
    const slug = `${prefix}-wlasny-kopia`;
    await expect(slugs((await create({ slug, status: "DRAFT" })).id)).resolves.toBe(slug);
  });

  it("gets a free SKU and address every time, however long they are", async () => {
    const long = "A".repeat(40);
    const source = await create({ sku: long, name: "N".repeat(150) });
    const [first, second] = [await copy(source.id), await copy(source.id)];
    expect(first.sku).toBe(`${"A".repeat(34)}-KOPIA`);
    expect(second.sku).toBe(`${"A".repeat(32)}-KOPIA-2`);
    expect(first.slug).not.toBe(second.slug);
    expect(first.name).toHaveLength(150);
    expect(first.name.endsWith(" (kopia)")).toBe(true);
  });

  it("keeps its photos when the original loses them, and the other way round", async () => {
    const url = await newPhoto();
    const source = await create({ photos: [{ url, alt: "Opis" }] });
    const made = await copy(source.id);
    const files = () => db.mediaFile.count({ where: { key: mediaKeyOf(url)! } });
    const clean = () => removeUnusedMedia(new Date(Date.now() + 2 * unusedMediaMs));
    const dropPhotos = async (productId: string) => {
      const opened = await getAdminProduct(productId);
      const result = await updateProduct({
        productId,
        version: opened!.version,
        product: { ...opened!.values, photos: [] },
      });
      expect(result.ok).toBe(true);
    };

    await dropPhotos(source.id);
    await clean();
    expect(await files()).toBe(1);
    await dropPhotos(made.id);
    await clean();
    expect(await files()).toBe(0);
  });

  it("is refused for a deleted product and to everyone but an admin with 2FA", async () => {
    const source = await create();
    const count = () => db.product.count({ where: { categoryId } });
    const before = await count();
    for (const cookie of others) {
      actAs(cookie);
      await expect(duplicateProduct({ productId: source.id })).resolves.toEqual({
        ok: false,
        error: "unauthorized",
      });
    }
    actAs(admin.cookie);
    await deleteProduct({ productId: source.id });
    await expect(duplicateProduct({ productId: source.id })).resolves.toEqual({
      ok: false,
      error: "product_deleted",
    });
    await expect(duplicateProduct({ productId: "nie-ma" })).resolves.toEqual({
      ok: false,
      error: "not_found",
    });
    expect(await count()).toBe(before);
  });
});

describe("the preview of a product", () => {
  const priceOf = async (id: string) => {
    const now = new Date();
    const record = await fetchProductPreview(id, now);
    return record && toCatalogProduct(record, now)?.price;
  };

  it("shows a draft with the price it would start with, while the shop knows nothing of it", async () => {
    const draft = await create({
      status: "DRAFT",
      sale: { enabled: true, price: "49,99", from: "", to: "" },
    });
    await expect(priceOf(draft.id)).resolves.toMatchObject({ gross: 4999, regularGross: 5999 });
    await expect(fetchProductPage(draft.slug)).resolves.toEqual({ kind: "missing" });
    expect((await fetchSitemapEntries()).map(({ path }) => path)).not.toContain(
      `/produkt/${draft.slug}`,
    );
    // Looking at it does not start the history of its price.
    await expect(db.priceHistory.count({ where: { productId: draft.id } })).resolves.toBe(0);
  });

  it("shows a hidden product, and not a deleted one", async () => {
    const product = await create();
    await db.product.update({ where: { id: product.id }, data: { status: "HIDDEN" } });
    await expect(priceOf(product.id)).resolves.toMatchObject({ gross: 5999 });
    await deleteProduct({ productId: product.id });
    await expect(fetchProductPreview(product.id, new Date())).resolves.toBeNull();
  });
});
