import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), ...cache }));

import * as audit from "@/lib/admin/audit";
import {
  createProduct,
  deleteProduct,
  setProductSalesPaused,
  setProductVisibility,
  updateProduct,
} from "@/lib/admin/product-actions";
import { getAdminProduct } from "@/lib/admin/product-form";
import * as passwordCheck from "@/lib/auth/password-check";
import { loadCartView } from "@/lib/cart/cart-view";
import { fetchProductPage } from "@/lib/catalog/queries";
import { toCatalogProduct } from "@/lib/catalog/product-view";
import { db } from "@/lib/db";
import { removeUnusedMedia, storeImage, unusedMediaMs } from "@/lib/media/media-files";
import type { ProductFormInput } from "@/lib/validation/product-form";
import { addDays, warsawDayKey, warsawDayStart } from "@/lib/warsaw-day";
import { productInput } from "../helpers/product-form";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

const prefix = "product-form-test";
const domain = "product-form.example.com";
const ip = "203.0.113.80";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let adminWithout2fa: { cookie: string };
let customer: { cookie: string };
let categoryId = "";
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

async function removeFixtures() {
  const inTest = { product: { slug: { startsWith: prefix } } };
  await db.cart.deleteMany({ where: { items: { some: inTest } } });
  await db.priceHistory.deleteMany({ where: inTest });
  await db.faqItem.deleteMany({ where: inTest });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.redirect.deleteMany({ where: { fromPath: { startsWith: `/produkt/${prefix}` } } });
  await db.category.deleteMany({ where: { slug: prefix } });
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
  categoryId = (await db.category.create({ data: { slug: prefix, name: "Formularz testowy" } })).id;
});
afterAll(removeFixtures);

beforeEach(async () => {
  vi.restoreAllMocks();
  cache.updateTag.mockClear();
  cache.refresh.mockClear();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  actAs(admin.cookie);
});

let counter = 0;
const nextSlug = () => `${prefix}-${++counter}`;

const input = (changes: Partial<ProductFormInput> = {}) =>
  productInput({
    slug: nextSlug(),
    sku: `PFT-${counter}`,
    categoryId,
    status: "ACTIVE",
    ...changes,
  });

async function create(changes: Partial<ProductFormInput> = {}) {
  const product = input(changes);
  const result = await createProduct({ product });
  if (!result.ok) throw new Error(`not created: ${result.error}`);
  return { id: result.data.productId, slug: product.slug };
}

async function open(id: string) {
  const product = await getAdminProduct(id);
  if (!product) throw new Error("no such product");
  return product;
}

// Opens the form, changes some fields and saves, the way the panel does.
async function edit(id: string, changes: Partial<ProductFormInput>) {
  const { version, values } = await open(id);
  return updateProduct({ productId: id, version, product: { ...values, ...changes } });
}

const redirects = async () =>
  Object.fromEntries(
    (await db.redirect.findMany({ where: { fromPath: { startsWith: `/produkt/${prefix}` } } })).map(
      ({ fromPath, toPath }) => [fromPath, toPath],
    ),
  );

const ranges = (productId: string) =>
  db.priceHistory.findMany({ where: { productId }, orderBy: { validFrom: "asc" } });

const newPhoto = async () => {
  const bytes = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#2288ee" },
  })
    .jpeg()
    .toBuffer();
  return (await storeImage(bytes, "products", { actorId: admin.userId, ip })).url;
};

describe("authorisation of the product form", () => {
  it("refuses everyone but an admin with 2FA", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    cache.updateTag.mockClear();
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      const refused = { ok: false, error: "unauthorized" };
      await expect(createProduct({ product: input() })).resolves.toEqual(refused);
      await expect(updateProduct({ productId: id, version, product: values })).resolves.toEqual(
        refused,
      );
    }
    expect(cache.updateTag).not.toHaveBeenCalled();
  });
});

describe("a new product", () => {
  it("lands in the shop with everything from the form", async () => {
    const url = await newPhoto();
    const { id, slug } = await create({
      name: "Uchwyt magnetyczny",
      photos: [{ url, alt: "Uchwyt w szafie" }],
      faqs: [{ question: "Czy pasuje?", answer: "Tak." }],
      material: "PETG",
      safetyWarnings: "Trzymaj z dala od dzieci.",
      sale: { enabled: true, price: "49,99", from: "", to: "" },
    });
    const lookup = await fetchProductPage(slug);
    if (lookup.kind !== "found") throw new Error(lookup.kind);
    expect(lookup.page).toMatchObject({
      name: "Uchwyt magnetyczny",
      description: "Opis uchwytu.",
      material: "PETG",
      safetyWarnings: "Trzymaj z dala od dzieci.",
      safetyInfo: null,
      images: [{ url, alt: "Uchwyt w szafie" }],
      faqs: [{ question: "Czy pasuje?", answer: "Tak." }],
    });
    expect(toCatalogProduct(lookup.page, new Date())?.price).toMatchObject({
      gross: 4999,
      regularGross: 5999,
    });
    expect(cache.updateTag).toHaveBeenCalledWith("catalog");
    await expect(db.auditLog.findMany({ where: { entityId: id } })).resolves.toMatchObject([
      { action: "product.create", actorId: admin.userId, ip, after: { slug, photos: 1 } },
    ]);
  });

  it("has no price history as a draft and starts one when it is published", async () => {
    const { id, slug } = await create({ status: "DRAFT", price: "80,00" });
    expect((await fetchProductPage(slug)).kind).toBe("missing");
    expect(await ranges(id)).toEqual([]);
    await expect(edit(id, { price: "70,00" })).resolves.toMatchObject({ ok: true });
    expect(await ranges(id)).toEqual([]);

    await expect(edit(id, { status: "ACTIVE" })).resolves.toMatchObject({ ok: true });
    expect(await ranges(id)).toMatchObject([{ effectiveGross: 7000, validTo: null }]);
    // Seen by customers, so it can be hidden, but it is no draft any more.
    await expect(edit(id, { status: "DRAFT" })).resolves.toMatchObject({ ok: true });
    await expect(open(id)).resolves.toMatchObject({
      published: true,
      values: { status: "HIDDEN" },
    });
  });

  it("gets a free address from its name", async () => {
    const name = `${prefix} żółty uchwyt`;
    for (const expected of ["", "-2", "-3"]) {
      const { id } = await create({ name, slug: "" });
      await expect(open(id)).resolves.toMatchObject({
        values: { slug: `${prefix}-zolty-uchwyt${expected}` },
      });
    }
  });

  it("is refused in a category that is gone, and nothing is left behind", async () => {
    const product = input({ categoryId: "gone" });
    await expect(createProduct({ product })).resolves.toEqual({
      ok: false,
      error: "category_missing",
    });
    expect(await db.product.count({ where: { slug: product.slug } })).toBe(0);
  });
});

describe("the address of a product", () => {
  it("redirects every old address straight to the new one, also after a way back", async () => {
    const { id, slug: first } = await create();
    const [second, third] = [nextSlug(), nextSlug()];
    const path = (slug: string) => `/produkt/${slug}`;

    await edit(id, { slug: second });
    await edit(id, { slug: third });
    expect(await redirects()).toMatchObject({
      [path(first)]: path(third),
      [path(second)]: path(third),
    });
    await expect(fetchProductPage(first)).resolves.toEqual({ kind: "moved", toPath: path(third) });

    await edit(id, { slug: first });
    const after = await redirects();
    expect(after).toMatchObject({ [path(second)]: path(first), [path(third)]: path(first) });
    expect(after).not.toHaveProperty(path(first));
    expect((await fetchProductPage(first)).kind).toBe("found");
  });

  it("leaves no redirect for a draft", async () => {
    const { id, slug } = await create({ status: "DRAFT" });
    await edit(id, { slug: nextSlug() });
    expect(await redirects()).not.toHaveProperty(`/produkt/${slug}`);
  });

  it("is refused when a product, a deleted one or a redirect holds it", async () => {
    const live = await create();
    const deleted = await create();
    await deleteProduct({ productId: deleted.id });
    const moved = await create();
    await edit(moved.id, { slug: nextSlug() });
    const { id } = await create();

    for (const [slug, error] of [
      [live.slug, "slug_taken"],
      [deleted.slug, "slug_deleted"],
      [moved.slug, "slug_redirected"],
    ] as const) {
      await expect(edit(id, { slug })).resolves.toEqual({ ok: false, error });
      await expect(createProduct({ product: input({ slug }) })).resolves.toEqual({
        ok: false,
        error,
      });
    }
  });

  it("goes to one of two products saved at the same time", async () => {
    const slug = nextSlug();
    const results = await Promise.all([
      createProduct({ product: input({ slug }) }),
      createProduct({ product: input({ slug }) }),
    ]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, error: "slug_taken" });
  });
});

describe("the SKU of a product", () => {
  it("belongs to one product, whatever the size of the letters", async () => {
    const other = await create();
    const { values } = await open(other.id);
    const { id } = await create();
    await expect(edit(id, { sku: values.sku.toLowerCase() })).resolves.toEqual({
      ok: false,
      error: "sku_taken",
    });
    await deleteProduct({ productId: other.id });
    await expect(edit(id, { sku: values.sku })).resolves.toEqual({
      ok: false,
      error: "sku_deleted",
    });
  });
});

describe("two people at one product", () => {
  it("refuses the form opened before someone else saved", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    await expect(edit(id, { name: "Pierwsza zmiana" })).resolves.toMatchObject({ ok: true });
    cache.updateTag.mockClear();
    await expect(
      updateProduct({ productId: id, version, product: { ...values, name: "Druga zmiana" } }),
    ).resolves.toEqual({ ok: false, error: "product_changed" });
    expect(cache.updateTag).not.toHaveBeenCalled();
    await expect(open(id)).resolves.toMatchObject({ values: { name: "Pierwsza zmiana" } });
  });

  it("lets one of two saves at the same moment through", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    const results = await Promise.all(
      ["Zmiana A", "Zmiana B"].map((name) =>
        updateProduct({ productId: id, version, product: { ...values, name } }),
      ),
    );
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, error: "product_changed" });
  });

  it("notices a change from the list, and one of the questions alone", async () => {
    const { id } = await create();
    const first = await open(id);
    await setProductSalesPaused({ productId: id, paused: true });
    await expect(
      updateProduct({ productId: id, version: first.version, product: first.values }),
    ).resolves.toEqual({ ok: false, error: "product_changed" });

    const second = await open(id);
    await edit(id, { faqs: [{ question: "Nowe?", answer: "Tak." }] });
    await expect(
      updateProduct({ productId: id, version: second.version, product: second.values }),
    ).resolves.toEqual({ ok: false, error: "product_changed" });
  });

  it("saves again with the version the last save returned", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    const saved = await updateProduct({ productId: id, version, product: values });
    if (!saved.ok) throw new Error(saved.error);
    await expect(
      updateProduct({ productId: id, version: saved.data.version, product: values }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("refuses a deleted product", async () => {
    const { id } = await create();
    const { version, values } = await open(id);
    await deleteProduct({ productId: id });
    await expect(updateProduct({ productId: id, version, product: values })).resolves.toEqual({
      ok: false,
      error: "product_deleted",
    });
  });
});

describe("the price from the form", () => {
  it("plans a promotion and keeps the past", async () => {
    const { id } = await create();
    const today = warsawDayKey(new Date());
    const days = { from: addDays(today, 5), to: addDays(today, 7) };
    await edit(id, { sale: { enabled: true, price: "49,99", ...days } });
    const planned = await ranges(id);
    expect(planned.map(({ effectiveGross }) => effectiveGross)).toEqual([5999, 4999, 5999]);
    expect(planned[1]!.validTo).toEqual(planned[2]!.validFrom);
    expect(warsawDayKey(planned[1]!.validFrom)).toBe(days.from);
    await expect(open(id)).resolves.toMatchObject({
      values: { sale: { enabled: true, price: "49,99", ...days } },
    });

    // Another field alone leaves the timeline as it was.
    await edit(id, { color: "Czarny" });
    expect(
      (await ranges(id)).map(({ effectiveGross, validFrom }) => [effectiveGross, validFrom]),
    ).toEqual(planned.map(({ effectiveGross, validFrom }) => [effectiveGross, validFrom]));

    await edit(id, { sale: { enabled: false, price: "", from: "", to: "" } });
    expect(await ranges(id)).toMatchObject([{ effectiveGross: 5999, validTo: null }]);
  });

  it("shows the lowest price from before the reduction", async () => {
    const { id, slug } = await create({ price: "40,00" });
    const monthAgo = new Date(Date.now() - 20 * 86_400_000);
    await db.priceHistory.updateMany({ where: { productId: id }, data: { validFrom: monthAgo } });
    await edit(id, { price: "60,00" });
    await edit(id, { sale: { enabled: true, price: "50,00", from: "", to: "" } });
    const lookup = await fetchProductPage(slug);
    if (lookup.kind !== "found") throw new Error(lookup.kind);
    expect(toCatalogProduct(lookup.page, new Date())?.price).toMatchObject({
      gross: 5000,
      regularGross: 6000,
      lowestPrice30dGross: 4000,
    });
  });

  it("opens a promotion that is over as switched off", async () => {
    const { id } = await create();
    await db.product.update({
      where: { id },
      data: {
        salePriceGross: 4999,
        saleStartsAt: new Date(Date.now() - 5 * 86_400_000),
        saleEndsAt: new Date(Date.now() - 86_400_000),
      },
    });
    await expect(open(id)).resolves.toMatchObject({ values: { sale: { enabled: false, to: "" } } });
    await expect(edit(id, { color: "Biały" })).resolves.toMatchObject({ ok: true });
  });

  it("starts a new promotion on the day the old one ended, up to midnight", async () => {
    const { id, slug } = await create();
    const now = new Date();
    await db.product.update({
      where: { id },
      data: {
        salePriceGross: 4500,
        saleStartsAt: new Date(now.getTime() - 86_400_000),
        saleEndsAt: new Date(now.getTime() - 1000),
      },
    });
    const today = warsawDayKey(now);
    await edit(id, { sale: { enabled: true, price: "49,99", from: today, to: today } });
    const lookup = await fetchProductPage(slug);
    if (lookup.kind !== "found") throw new Error(lookup.kind);
    const price = toCatalogProduct(lookup.page, new Date())?.price;
    expect(price).toMatchObject({ gross: 4999 });
    expect(price?.reducedUntil).toEqual(warsawDayStart(addDays(today, 1)));
  });

  it("does not bring back a promotion that ended while the form was open", async () => {
    const { id } = await create();
    const now = Date.now();
    const ended = new Date(now - 1000);
    const saleStartsAt = new Date(now - 86_400_000);
    await db.product.update({
      where: { id },
      data: { salePriceGross: 4500, saleStartsAt, saleEndsAt: new Date(now + 60_000) },
    });
    const { version, values } = await open(id);
    // Moves the end back under the same version, instead of waiting for it.
    await db.product.update({
      where: { id },
      data: { saleEndsAt: ended, updatedAt: new Date(version) },
    });
    const save = (sale: ProductFormInput["sale"]) =>
      updateProduct({ productId: id, version, product: { ...values, color: "Czarny", sale } });
    await expect(save({ ...values.sale, to: warsawDayKey(ended) })).resolves.toEqual({
      ok: false,
      error: "sale_ended",
    });
    await expect(save({ enabled: false, price: "", from: "", to: "" })).resolves.toMatchObject({
      ok: true,
    });
  });

  it("never guesses a VAT rate the form does not know", async () => {
    const { id } = await create();
    await db.product.update({ where: { id }, data: { vatRate: 7 } });
    await expect(edit(id, { color: "Czarny" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    await expect(open(id)).resolves.toMatchObject({ values: { vatRate: "7", color: "" } });
  });

  it("changes the cart, where the customer then sees the new amount", async () => {
    const { id } = await create();
    const cart = await db.cart.create({
      data: {
        tokenHash: `${prefix}-${id}`,
        expiresAt: new Date(Date.now() + 3_600_000),
        items: { create: { productId: id, quantity: 2 } },
      },
    });
    const total = async () => (await loadCartView(cart.id)).totals.itemsGross;
    expect(await total()).toBe(11_998);
    await edit(id, { price: "10,00" });
    expect(await total()).toBe(2000);
  });
});

describe("photos and questions", () => {
  it("keeps their order and takes a photo that is gone for a refusal", async () => {
    const [first, second] = [await newPhoto(), await newPhoto()];
    const { id } = await create({
      photos: [
        { url: first, alt: "Pierwsze" },
        { url: second, alt: "Drugie" },
      ],
    });
    const { values } = await open(id);
    await edit(id, { photos: values.photos.toReversed() });
    await expect(open(id)).resolves.toMatchObject({
      values: { photos: [{ alt: "Drugie" }, { alt: "Pierwsze" }] },
    });
    for (const url of [
      `/media/products/${"0".repeat(32)}.webp`,
      "https://evil.example/x.webp",
      "/media/products/../../.env",
    ]) {
      await expect(
        edit(id, { name: "Inna nazwa", photos: [{ url, alt: "Obce" }] }),
      ).resolves.toEqual({ ok: false, error: "photo_missing" });
    }
    await expect(open(id)).resolves.toMatchObject({ values: { name: values.name } });
  });

  it("frees the file of a photo that was taken off", async () => {
    const [kept, removed] = [await newPhoto(), await newPhoto()];
    const { id } = await create({ photos: [kept, removed].map((url) => ({ url, alt: "Uchwyt" })) });
    await edit(id, { photos: [{ url: kept, alt: "Uchwyt" }] });
    await removeUnusedMedia(new Date(Date.now() + unusedMediaMs + 60_000));
    const keys = (await db.mediaFile.findMany()).map(({ key }) => `/media/${key}`);
    expect(keys).toContain(kept);
    expect(keys).not.toContain(removed);
  });
});

describe("a save that fails", () => {
  it("changes nothing when the audit row cannot be written", async () => {
    const { id, slug } = await create();
    vi.spyOn(audit, "recordAudit").mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { version, values } = await open(id);
    await expect(
      updateProduct({
        productId: id,
        version,
        product: { ...values, slug: nextSlug(), price: "1,00" },
      }),
    ).resolves.toEqual({ ok: false, error: "server_error" });
    await expect(open(id)).resolves.toMatchObject({ version, values: { slug, price: "59,99" } });
    expect(await redirects()).not.toHaveProperty(`/produkt/${slug}`);
  });
});

describe("a description", () => {
  it("is stored clean, whatever is sent", async () => {
    const link = (href: string) => [{ type: "link", attrs: { href } }];
    const { id, slug } = await create({
      description: {
        type: "doc",
        content: [
          { type: "html", content: "<script>alert(1)</script>" },
          {
            type: "paragraph",
            content: [
              { type: "text", text: "zły", marks: link("javascript:alert(1)") },
              { type: "text", text: " dobry", marks: link("https://example.com") },
            ],
          },
        ],
      },
    });
    const stored = await db.product.findUniqueOrThrow({ where: { id } });
    expect(JSON.stringify(stored.descriptionRich)).not.toMatch(/javascript|script>/);
    expect(stored.description).toBe("zły dobry");
    const lookup = await fetchProductPage(slug);
    expect(lookup).toMatchObject({ page: { description: "zły dobry" } });
  });
});

describe("a visible product", () => {
  it("keeps its history when it is hidden from the list and published again in the form", async () => {
    const { id } = await create();
    const before = await ranges(id);
    await setProductVisibility({ productId: id, visible: false });
    await edit(id, { status: "ACTIVE" });
    expect(await ranges(id)).toEqual(before);
  });
});
