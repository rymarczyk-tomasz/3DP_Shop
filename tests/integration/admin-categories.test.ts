import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), ...cache }));

import type { Prisma } from "@/generated/prisma/client";
import * as audit from "@/lib/admin/audit";
import { getAdminCategory, listCategoryRows } from "@/lib/admin/categories";
import {
  createCategory,
  deleteCategory,
  moveCategory,
  setCategoryVisibility,
  updateCategory,
} from "@/lib/admin/category-actions";
import { createProduct, restoreProduct } from "@/lib/admin/product-actions";
import * as passwordCheck from "@/lib/auth/password-check";
import {
  fetchCategories,
  fetchCategoryPage,
  fetchProductPage,
  fetchSitemapEntries,
} from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { removeUnusedMedia, storeImage, unusedMediaMs } from "@/lib/media/media-files";
import { mediaKeyOf } from "@/lib/media/media-url";
import type { PublicMediaFolder } from "@/lib/storage";
import type { CategoryFormInput } from "@/lib/validation/category-form";
import { categoryInput } from "../helpers/category-form";
import { productInput } from "../helpers/product-form";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

const prefix = "admin-categories-test";
const domain = "admin-categories.example.com";
const ip = "203.0.113.81";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let adminWithout2fa: { cookie: string };
let customer: { cookie: string };
// Moving a category numbers all of them, so the ones of the seed get their positions back.
let seededOrder: { id: string; sortOrder: number }[] = [];
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

async function removeFixtures() {
  const inTest = { category: { slug: { startsWith: prefix } } };
  await db.priceHistory.deleteMany({ where: { product: inTest } });
  await db.product.deleteMany({ where: inTest });
  await db.faqItem.deleteMany({ where: inTest });
  await db.category.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.redirect.deleteMany({ where: { fromPath: { startsWith: `/kategoria/${prefix}` } } });
  await db.mediaFile.deleteMany();
  if (admin) await db.auditLog.deleteMany({ where: { actorId: admin.userId } });
  await removeUsers(`@${domain}`);
}

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};

beforeAll(async () => {
  await removeFixtures();
  seededOrder = await db.category.findMany({ select: { id: true, sortOrder: true } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  adminWithout2fa = await signedInAdmin({ twoFactor: false });
  customer = await signedInCustomer();
});
afterAll(async () => {
  await removeFixtures();
  for (const { id, sortOrder } of seededOrder) {
    await db.category.update({ where: { id }, data: { sortOrder } });
  }
});

beforeEach(async () => {
  vi.restoreAllMocks();
  cache.updateTag.mockClear();
  cache.refresh.mockClear();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  actAs(admin.cookie);
});

let counter = 0;
const nextSlug = () => `${prefix}-${++counter}`;
const path = (slug: string) => `/kategoria/${slug}`;
const input = (changes: Partial<CategoryFormInput> = {}) =>
  categoryInput({ slug: nextSlug(), ...changes });

async function create(changes: Partial<CategoryFormInput> = {}) {
  const category = input(changes);
  const result = await createCategory({ category });
  if (!result.ok) throw new Error(`not created: ${result.error}`);
  return { id: result.data.categoryId, slug: category.slug };
}

async function open(id: string) {
  const category = await getAdminCategory(id);
  if (!category) throw new Error("no such category");
  return category;
}

// Opens the form, changes some fields and saves, the way the panel does.
async function edit(id: string, changes: Partial<CategoryFormInput>) {
  const { version, values } = await open(id);
  return updateCategory({ categoryId: id, version, category: { ...values, ...changes } });
}

const addProductTo = (
  categoryId: string,
  data: Partial<Prisma.ProductUncheckedCreateInput> = {},
) => {
  const slug = nextSlug();
  return db.product.create({
    data: {
      slug,
      sku: slug,
      name: "Uchwyt",
      description: "Opis.",
      priceGross: 5000,
      status: "ACTIVE",
      categoryId,
      ...data,
    },
  });
};

const redirects = async () =>
  Object.fromEntries(
    (await db.redirect.findMany({ where: { fromPath: { startsWith: path(prefix) } } })).map(
      ({ fromPath, toPath }) => [fromPath, toPath],
    ),
  );

const idsInOrder = async () => (await listCategoryRows()).map(({ id }) => id);

const newPhoto = async (folder: PublicMediaFolder = "categories") => {
  const bytes = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#2288ee" },
  })
    .jpeg()
    .toBuffer();
  return (await storeImage(bytes, folder, { actorId: admin.userId, ip })).url;
};

// Deletes what is on the screen now, the way the list does.
async function remove(categoryId: string, successorId: string) {
  const row = (await listCategoryRows()).find(({ id }) => id === categoryId);
  const version = row?.version ?? new Date().toISOString();
  return deleteCategory({ categoryId, version, successorId });
}

describe("authorisation of the category actions", () => {
  it("refuses everyone but an admin with 2FA", async () => {
    const { id } = await create();
    const other = await create();
    const { version, values } = await open(id);
    const order = await idsInOrder();
    cache.updateTag.mockClear();
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      for (const call of [
        () => createCategory({ category: input() }),
        () => updateCategory({ categoryId: id, version, category: values }),
        () => setCategoryVisibility({ categoryId: id, place: "showInNav", visible: false }),
        () => moveCategory({ categoryId: id, order, to: 0 }),
        () => deleteCategory({ categoryId: id, version, successorId: other.id }),
      ]) {
        await expect(call()).resolves.toEqual({ ok: false, error: "unauthorized" });
      }
    }
    expect(cache.updateTag).not.toHaveBeenCalled();
    await expect(open(id)).resolves.toMatchObject({ version });
  });

  it("refuses input outside the schema", async () => {
    const { id } = await create();
    const invalid = { ok: false, error: "invalid_input" };
    await expect(
      setCategoryVisibility({ categoryId: id, place: "slug", visible: true }),
    ).resolves.toEqual(invalid);
    await expect(moveCategory({ categoryId: id, order: [], to: 0 })).resolves.toEqual(invalid);
    await expect(moveCategory({ categoryId: id, order: [id], to: -1 })).resolves.toEqual(invalid);
    await expect(deleteCategory({ categoryId: id })).resolves.toEqual(invalid);
  });
});

describe("a new category", () => {
  it("lands in the shop with everything from the form, at the end of the menu", async () => {
    const imageUrl = await newPhoto();
    const { id, slug } = await create({
      name: "Latarki",
      tileSubtitle: "Do szafy",
      description: "Krótki opis.",
      longDescription: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Mocno", marks: [{ type: "bold" }] }],
          },
          { type: "image", attrs: { src: "https://evil.example/x.png" } },
        ],
      },
      imageUrl,
      faqs: [{ question: "Jak zamontować?", answer: "Na wkręty." }],
      showOnHome: false,
      seoTitle: "Uchwyty na latarki",
    });
    const lookup = await fetchCategoryPage(slug);
    if (lookup.kind !== "found") throw new Error(lookup.kind);
    expect(lookup.page).toMatchObject({
      name: "Latarki",
      description: "Krótki opis.",
      longDescription: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Mocno", marks: [{ type: "bold" }] }],
          },
        ],
      },
      imageUrl,
      faqs: [{ question: "Jak zamontować?", answer: "Na wkręty." }],
      seoTitle: "Uchwyty na latarki",
    });
    expect((await fetchCategories()).at(-1)).toMatchObject({
      slug,
      tileSubtitle: "Do szafy",
      imageUrl,
      showInNav: true,
      showOnHome: false,
    });
    expect((await fetchSitemapEntries()).map((entry) => entry.path)).toContain(path(slug));
    expect(cache.updateTag).toHaveBeenCalledWith("catalog");
    await expect(db.auditLog.findMany({ where: { entityId: id } })).resolves.toMatchObject([
      {
        action: "category.create",
        actorId: admin.userId,
        ip,
        after: { slug, photo: true, faqs: 1 },
      },
    ]);
  });

  it("gets a free address from its name", async () => {
    const name = `${prefix} żółte`;
    for (const expected of ["", "-2"]) {
      const { id } = await create({ name, slug: "" });
      await expect(open(id)).resolves.toMatchObject({
        values: { slug: `${prefix}-zolte${expected}` },
      });
    }
  });

  it("takes only a photo uploaded for a category", async () => {
    const photo_missing = { ok: false, error: "photo_missing" };
    for (const imageUrl of ["https://example.com/a.webp", await newPhoto("products")]) {
      const category = input({ imageUrl });
      await expect(createCategory({ category })).resolves.toEqual(photo_missing);
      expect(await db.category.count({ where: { slug: category.slug } })).toBe(0);
    }
  });
});

describe("the photo of a category", () => {
  it("stays while it is used and goes away with the retention job afterwards", async () => {
    const imageUrl = await newPhoto();
    const { id } = await create({ imageUrl });
    const later = new Date(Date.now() + 2 * unusedMediaMs);
    const files = () => db.mediaFile.count({ where: { key: mediaKeyOf(imageUrl)! } });
    await removeUnusedMedia(later);
    expect(await files()).toBe(1);
    await expect(edit(id, { imageUrl: "" })).resolves.toMatchObject({ ok: true });
    await removeUnusedMedia(later);
    expect(await files()).toBe(0);
  });
});

describe("the address of a category", () => {
  it("redirects every old address straight to the new one, also after a way back", async () => {
    const { id, slug: first } = await create();
    const [second, third] = [nextSlug(), nextSlug()];
    await edit(id, { slug: second });
    await edit(id, { slug: third });
    expect(await redirects()).toMatchObject({
      [path(first)]: path(third),
      [path(second)]: path(third),
    });
    await expect(fetchCategoryPage(first)).resolves.toEqual({ kind: "moved", toPath: path(third) });

    await edit(id, { slug: first });
    expect(await redirects()).not.toHaveProperty(path(first));
    expect((await fetchCategoryPage(first)).kind).toBe("found");
  });

  it("is refused when a category or a redirect holds it", async () => {
    const live = await create();
    const moved = await create();
    await edit(moved.id, { slug: nextSlug() });
    const { id } = await create();
    for (const [slug, error] of [
      [live.slug, "slug_taken"],
      [moved.slug, "slug_redirected"],
    ] as const) {
      await expect(edit(id, { slug })).resolves.toEqual({ ok: false, error });
      await expect(createCategory({ category: input({ slug }) })).resolves.toEqual({
        ok: false,
        error,
      });
    }
  });

  it("goes to one of two categories saved at the same time", async () => {
    const slug = nextSlug();
    const results = await Promise.all(
      [1, 2].map(() => createCategory({ category: input({ slug }) })),
    );
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, error: "slug_taken" });
  });
});

describe("two tabs with one category", () => {
  const changed = { ok: false, error: "category_changed" };

  it("lets one of two saves at the same moment through", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    const results = await Promise.all(
      ["Zmiana A", "Zmiana B"].map((name) =>
        updateCategory({ categoryId: id, version, category: { ...values, name } }),
      ),
    );
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results).toContainEqual(changed);
  });

  it("notices a switch of the list and a change of the questions alone", async () => {
    const { id } = await create();
    const first = await open(id);
    await setCategoryVisibility({ categoryId: id, place: "showInNav", visible: false });
    await expect(
      updateCategory({ categoryId: id, version: first.version, category: first.values }),
    ).resolves.toEqual(changed);
    await expect(open(id)).resolves.toMatchObject({ values: { showInNav: false } });

    const second = await open(id);
    await edit(id, { faqs: [{ question: "Nowe?", answer: "Tak." }] });
    await expect(
      updateCategory({ categoryId: id, version: second.version, category: second.values }),
    ).resolves.toEqual(changed);
  });

  it("saves again with the version the last save returned, also after a move", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    const saved = await updateCategory({ categoryId: id, version, category: values });
    if (!saved.ok) throw new Error(saved.error);
    await moveCategory({ categoryId: id, order: await idsInOrder(), to: 0 });
    await expect(
      updateCategory({ categoryId: id, version: saved.data.version, category: values }),
    ).resolves.toMatchObject({ ok: true });
  });
});

describe("the switches of the list", () => {
  it("change one place, and a second click changes nothing", async () => {
    const { id, slug } = await create();
    const hide = () =>
      setCategoryVisibility({ categoryId: id, place: "showOnHome", visible: false });
    cache.updateTag.mockClear();
    await expect(hide()).resolves.toEqual({ ok: true, data: { changed: true } });
    await expect(hide()).resolves.toEqual({ ok: true, data: { changed: false } });
    expect(cache.updateTag).toHaveBeenCalledTimes(1);
    expect((await fetchCategories()).find((category) => category.slug === slug)).toMatchObject({
      showInNav: true,
      showOnHome: false,
    });
    await expect(
      db.auditLog.findMany({ where: { entityId: id, action: "category.visibility" } }),
    ).resolves.toMatchObject([{ before: { showOnHome: true }, after: { showOnHome: false } }]);
  });
});

describe("the order of the categories", () => {
  it("changes in the menu, also from equal positions", async () => {
    const [a, b] = [await create(), await create()];
    await db.category.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { sortOrder: 500 } });
    const order = await idsInOrder();
    const last = order.length - 1;
    const lastId = order[last]!;
    await expect(moveCategory({ categoryId: lastId, order, to: last - 1 })).resolves.toMatchObject({
      ok: true,
    });
    const expected = [...order.slice(0, last - 1), lastId, order[last - 1]];
    expect(await idsInOrder()).toEqual(expected);
    await expect(
      db.auditLog.findMany({ where: { entityId: lastId, action: "category.move" } }),
    ).resolves.toMatchObject([{ before: { position: last }, after: { position: last - 1 } }]);
  });

  it("refuses a move made on an older list, and one of two at the same moment", async () => {
    const { id } = await create();
    const old = await idsInOrder();
    const { id: added } = await create();
    const refused = { ok: false, error: "order_changed" };
    await expect(moveCategory({ categoryId: id, order: old, to: 0 })).resolves.toEqual(refused);

    const order = await idsInOrder();
    const results = await Promise.all(
      [id, added].map((categoryId) => moveCategory({ categoryId, order, to: 0 })),
    );
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results).toContainEqual(refused);
  });
});

describe("deleting a category", () => {
  it("is refused while any product, also a hidden one, is in it", async () => {
    const { id, slug } = await create();
    const other = await create();
    await addProductTo(id, { status: "HIDDEN" });
    await expect(remove(id, other.id)).resolves.toEqual({
      ok: false,
      error: "has_products",
    });
    expect((await fetchCategoryPage(slug)).kind).toBe("found");
  });

  it("hands its addresses and deleted products over to another category", async () => {
    const { id, slug: first } = await create({ faqs: [{ question: "Jak?", answer: "Tak." }] });
    const slug = nextSlug();
    await edit(id, { slug });
    const other = await create();
    const product = await addProductTo(id, { deletedAt: new Date() });
    await expect(listCategoryRows()).resolves.toContainEqual(
      expect.objectContaining({ id, products: 0, deletedProducts: 1 }),
    );

    await expect(remove(id, other.id)).resolves.toMatchObject({
      ok: true,
    });
    const moved = { kind: "moved", toPath: path(other.slug) };
    for (const old of [first, slug]) await expect(fetchCategoryPage(old)).resolves.toEqual(moved);
    await expect(fetchProductPage(product.slug)).resolves.toEqual(moved);
    expect((await fetchSitemapEntries()).map((entry) => entry.path)).not.toContain(path(slug));
    expect(
      await db.faqItem.count({ where: { question: "Jak?", categoryId: null, productId: null } }),
    ).toBe(0);
    await expect(restoreProduct({ productId: product.id })).resolves.toMatchObject({ ok: true });
    expect((await fetchProductPage(product.slug)).kind).toBe("found");
    await expect(
      db.auditLog.findMany({ where: { entityId: id, action: "category.delete" } }),
    ).resolves.toMatchObject([{ before: { slug }, after: { movedProducts: 1 } }]);
  });

  it("is refused when the category was saved after the list was opened", async () => {
    const { id, slug } = await create();
    const other = await create();
    const { version } = await open(id);
    await edit(id, { description: "Nowy opis." });
    await expect(
      deleteCategory({ categoryId: id, version, successorId: other.id }),
    ).resolves.toEqual({ ok: false, error: "deletion_outdated" });
    expect((await fetchCategoryPage(slug)).kind).toBe("found");
  });

  it("needs another category that exists", async () => {
    const { id } = await create();
    for (const successorId of [id, "gone"]) {
      await expect(remove(id, successorId)).resolves.toEqual({
        ok: false,
        error: "successor_missing",
      });
    }
    const other = await create();
    await remove(id, other.id);
    await expect(remove(id, other.id)).resolves.toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("never leaves a product added at the same moment without a category", async () => {
    for (let round = 0; round < 5; round += 1) {
      const { id } = await create();
      const other = await create();
      const slug = nextSlug();
      const [added, deleted] = await Promise.all([
        createProduct({ product: productInput({ slug, sku: slug, categoryId: id }) }),
        remove(id, other.id),
      ]);
      expect([added, deleted].filter(({ ok }) => ok)).toHaveLength(1);
      if (added.ok) expect(deleted).toEqual({ ok: false, error: "has_products" });
      else expect(added).toEqual({ ok: false, error: "category_missing" });
    }
  });
});

describe("a failed audit entry", () => {
  it("takes every change back with it", async () => {
    const { id, slug } = await create();
    const other = await create();
    const order = await idsInOrder();
    const before = await open(id);
    vi.spyOn(audit, "recordAudit").mockRejectedValue(new Error("no audit"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = { ok: false, error: "server_error" };
    await expect(edit(id, { slug: nextSlug() })).resolves.toEqual(failed);
    await expect(moveCategory({ categoryId: id, order, to: 0 })).resolves.toEqual(failed);
    await expect(remove(id, other.id)).resolves.toEqual(failed);
    await expect(open(id)).resolves.toEqual(before);
    expect(await idsInOrder()).toEqual(order);
    expect(await redirects()).not.toHaveProperty(path(slug));
  });
});
