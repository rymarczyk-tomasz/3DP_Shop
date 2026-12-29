import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), ...cache }));

import { POST as uploadMedia } from "@/app/api/admin/media/route";
import { GET as readMedia } from "@/app/media/[folder]/[file]/route";
import type { Prisma } from "@/generated/prisma/client";
import * as audit from "@/lib/admin/audit";
import {
  deleteProduct,
  restoreProduct,
  setProductAvailability,
  setProductSalesPaused,
  setProductVisibility,
} from "@/lib/admin/product-actions";
import { listAdminProducts } from "@/lib/admin/products";
import * as passwordCheck from "@/lib/auth/password-check";
import { loadCartView } from "@/lib/cart/cart-view";
import { fetchProductPage } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { lockMediaFiles, removeUnusedMedia, unusedMediaMs } from "@/lib/media/media-files";
import { mediaKeyOf } from "@/lib/media/media-url";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { getStorage } from "@/lib/storage";
import type { UploadedMedia } from "@/lib/types/media";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

const prefix = "admin-products-test";
const domain = "admin-products.example.com";
const ip = "203.0.113.79";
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
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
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
  categoryId = (await db.category.create({ data: { slug: prefix, name: "Produkty testowe" } })).id;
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
async function createProduct(data: Partial<Prisma.ProductUncheckedCreateInput> = {}) {
  counter += 1;
  const product = await db.product.create({
    data: {
      slug: `${prefix}-${counter}`,
      sku: `APT-${counter}`,
      name: `Uchwyt testowy ${counter}`,
      description: "Opis",
      priceGross: 5000,
      status: "ACTIVE",
      publishedAt: new Date(Date.now() - 86_400_000),
      categoryId,
      ...data,
    },
  });
  if (product.publishedAt) await rebuildPriceTimeline(product.id, product.publishedAt);
  return product;
}

const auditOf = (entityId: string) =>
  db.auditLog.findMany({ where: { entityId }, orderBy: { createdAt: "asc" } });

describe("authorisation of product actions", () => {
  const actions = {
    setProductVisibility: () => setProductVisibility({ productId: "x", visible: true }),
    setProductSalesPaused: () => setProductSalesPaused({ productId: "x", paused: true }),
    setProductAvailability: () => setProductAvailability({ productId: "x", availability: "READY" }),
    deleteProduct: () => deleteProduct({ productId: "x" }),
    restoreProduct: () => restoreProduct({ productId: "x" }),
  };

  it.each(Object.entries(actions))("%s refuses everyone but an admin with 2FA", async (_, act) => {
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      await expect(act()).resolves.toEqual({ ok: false, error: "unauthorized" });
    }
    expect(cache.updateTag).not.toHaveBeenCalled();
    actAs(admin.cookie);
    await expect(act()).resolves.toEqual({ ok: false, error: "not_found" });
  });
});

describe("quick changes", () => {
  it("hides and shows a product, with an audit row and a fresh shop each time", async () => {
    const { id: productId } = await createProduct();
    for (const visible of [false, true]) {
      await expect(setProductVisibility({ productId, visible })).resolves.toEqual({
        ok: true,
        data: { changed: true },
      });
      // A second click, or another tab, repeats the change instead of undoing it.
      await expect(setProductVisibility({ productId, visible })).resolves.toEqual({
        ok: true,
        data: { changed: false },
      });
    }
    const rows = await auditOf(productId);
    expect(rows.map(({ action }) => action)).toEqual(["product.visibility", "product.visibility"]);
    expect(rows[0]).toMatchObject({
      actorId: admin.userId,
      ip,
      before: { status: "ACTIVE" },
      after: { status: "HIDDEN" },
    });
    // The shop is refreshed by the two changes, not by the two repeated clicks.
    expect(cache.updateTag.mock.calls).toEqual([["catalog"], ["catalog"]]);
    expect(cache.refresh).toHaveBeenCalledTimes(2);
  });

  it("asks for the lead time once and keeps it for the next switch", async () => {
    const { id: productId } = await createProduct();
    const madeToOrder = { productId, availability: "MADE_TO_ORDER" };
    await expect(setProductAvailability(madeToOrder)).resolves.toEqual({
      ok: false,
      error: "lead_time_required",
    });
    for (const leadTimeDays of [0, 1.5, 91]) {
      await expect(setProductAvailability({ ...madeToOrder, leadTimeDays })).resolves.toEqual({
        ok: false,
        error: "invalid_input",
      });
    }
    await setProductAvailability({ ...madeToOrder, leadTimeDays: 7 });
    await setProductAvailability({ productId, availability: "READY" });
    await expect(setProductAvailability(madeToOrder)).resolves.toMatchObject({ ok: true });
    await expect(db.product.findUnique({ where: { id: productId } })).resolves.toMatchObject({
      availability: "MADE_TO_ORDER",
      leadTimeDays: 7,
    });

    // Another tab changed the days; a switch from an old page leaves them alone.
    await db.product.update({ where: { id: productId }, data: { leadTimeDays: 14 } });
    await setProductAvailability({ productId, availability: "READY" });
    await setProductAvailability(madeToOrder);
    await expect(db.product.findUnique({ where: { id: productId } })).resolves.toMatchObject({
      leadTimeDays: 14,
    });
  });

  it("deletes softly and brings everything back", async () => {
    const { id: productId, slug } = await createProduct({ salesPaused: true });
    await expect(deleteProduct({ productId })).resolves.toMatchObject({ ok: true });

    await expect(fetchProductPage(slug)).resolves.toEqual({
      kind: "moved",
      toPath: `/kategoria/${prefix}`,
    });
    await expect(setProductSalesPaused({ productId, paused: false })).resolves.toEqual({
      ok: false,
      error: "product_deleted",
    });

    await expect(restoreProduct({ productId })).resolves.toMatchObject({ ok: true });
    await expect(fetchProductPage(slug)).resolves.toMatchObject({
      kind: "found",
      page: { salesPaused: true },
    });
    await expect(db.priceHistory.count({ where: { productId } })).resolves.toBe(1);
  });

  it("changes nothing when the audit row cannot be written", async () => {
    const { id: productId } = await createProduct();
    vi.spyOn(audit, "recordAudit").mockRejectedValueOnce(new Error("no audit"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(deleteProduct({ productId })).resolves.toEqual({
      ok: false,
      error: "server_error",
    });
    await expect(db.product.findUnique({ where: { id: productId } })).resolves.toMatchObject({
      deletedAt: null,
    });
  });
});

describe("the first publication", () => {
  it("starts the price history then, and never again", async () => {
    const { id: productId } = await createProduct({ status: "DRAFT", publishedAt: null });
    // A price the draft had for a while; no customer ever saw it.
    await rebuildPriceTimeline(productId, new Date(Date.now() - 5 * 86_400_000));
    await db.product.update({ where: { id: productId }, data: { priceGross: 7000 } });

    const before = Date.now();
    await setProductVisibility({ productId, visible: true });
    const [range, ...rest] = await db.priceHistory.findMany({ where: { productId } });
    expect(rest).toEqual([]);
    expect(range).toMatchObject({ effectiveGross: 7000, validTo: null });
    expect(range!.validFrom.getTime()).toBeGreaterThanOrEqual(before);

    await setProductVisibility({ productId, visible: false });
    await setProductVisibility({ productId, visible: true });
    await expect(db.priceHistory.findMany({ where: { productId } })).resolves.toEqual([range]);
  });
});

describe("listAdminProducts", () => {
  it("filters by phrase, category, availability and visibility", async () => {
    const ready = await createProduct({ name: "Wieszak na łuskę zielony", sku: "APT-LUSKA" });
    const paused = await createProduct({
      name: "Wieszak na łuskę szary",
      salesPaused: true,
      availability: "MADE_TO_ORDER",
      leadTimeDays: 5,
    });
    const draft = await createProduct({
      name: "Wieszak na łuskę szkic",
      status: "DRAFT",
      publishedAt: null,
    });
    const deleted = await createProduct({
      name: "Wieszak na łuskę stary",
      deletedAt: new Date(),
    });
    const ids = async (filter: Partial<Parameters<typeof listAdminProducts>[0]>) =>
      (await listAdminProducts({ phrase: "luske wieszak", page: 1, ...filter })).products.map(
        ({ id }) => id,
      );

    expect(new Set(await ids({}))).toEqual(new Set([ready.id, paused.id, draft.id]));
    expect(await ids({ phrase: "apt-luska" })).toEqual([ready.id]);
    expect(await ids({ phrase: "100%" })).toEqual([]);
    expect(await ids({ stock: "paused" })).toEqual([paused.id]);
    expect(await ids({ stock: "made_to_order" })).toEqual([paused.id]);
    expect(new Set(await ids({ stock: "ready" }))).toEqual(new Set([ready.id, draft.id]));
    expect(await ids({ visibility: "draft" })).toEqual([draft.id]);
    expect(await ids({ visibility: "deleted" })).toEqual([deleted.id]);
    expect(await ids({ visibility: "hidden" })).toEqual([]);
    expect(await ids({ categorySlug: "organizery" })).toEqual([]);
    expect(await ids({ categorySlug: prefix, stock: "paused" })).toEqual([paused.id]);
  });

  it("shows the price of now, with the regular one during a promotion", async () => {
    const sale = await createProduct({ name: "Promocyjny wieszak", salePriceGross: 4000 });
    const later = await createProduct({
      name: "Promocyjny później",
      salePriceGross: 4000,
      saleStartsAt: new Date(Date.now() + 86_400_000),
    });
    const { products } = await listAdminProducts({ phrase: "promocyjny", page: 1 });
    expect(products.find(({ id }) => id === sale.id)).toMatchObject({
      priceGross: 4000,
      regularPriceGross: 5000,
    });
    expect(products.find(({ id }) => id === later.id)).toMatchObject({
      priceGross: 5000,
      regularPriceGross: null,
    });
  });
});

describe("a cart with a product the admin changes", () => {
  it("blocks a paused product and drops a hidden or deleted one by name", async () => {
    const { id: productId, name } = await createProduct();
    const cart = await db.cart.create({ data: { items: { create: { productId, quantity: 1 } } } });
    const view = () => loadCartView(cart.id);

    await setProductSalesPaused({ productId, paused: true });
    expect((await view()).totals.checkoutBlockers).toEqual(["sales_paused"]);
    await setProductSalesPaused({ productId, paused: false });
    expect((await view()).totals.checkoutBlockers).toEqual([]);

    await setProductVisibility({ productId, visible: false });
    expect(await view()).toMatchObject({ removedNames: [name], totals: { lines: [] } });
    await setProductVisibility({ productId, visible: true });
    await deleteProduct({ productId });
    expect(await view()).toMatchObject({ removedNames: [name], totals: { lines: [] } });
    await restoreProduct({ productId });
    expect((await view()).totals.lines).toHaveLength(1);
  });
});

const photo = () =>
  sharp({ create: { width: 30, height: 20, channels: 3, background: "#2288ee" } })
    .withExif({ IFD0: { Artist: "Jan Testowy" } })
    .jpeg()
    .toBuffer();

function uploadRequest(
  body: Uint8Array,
  headers: Record<string, string> = {},
  folder = "products",
) {
  const all = new Headers(request.headers);
  all.set("sec-fetch-site", "same-origin");
  for (const [name, value] of Object.entries(headers)) all.set(name, value);
  return new Request(`http://localhost/api/admin/media?folder=${folder}`, {
    method: "POST",
    headers: all,
    body: new Uint8Array(body),
  });
}

async function upload(): Promise<UploadedMedia> {
  const response = await uploadMedia(uploadRequest(await photo()));
  expect(response.status).toBe(201);
  return (await response.json()) as UploadedMedia;
}

const read = (url: string) => {
  const [, , folder = "", file = ""] = url.split("/");
  return readMedia(new Request(`http://localhost${url}`), {
    params: Promise.resolve({ folder, file }),
  });
};

describe("photo upload", () => {
  it("stores a clean copy under a random name and serves it for good", async () => {
    const media = await upload();
    expect(media).toMatchObject({ width: 30, height: 20 });
    expect(media.url).toMatch(/^\/media\/products\/[0-9a-f]{32}\.webp$/);

    const response = await read(media.url);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.includes("Testowy")).toBe(false);

    const file = await db.mediaFile.findUniqueOrThrow({ where: { key: mediaKeyOf(media.url)! } });
    expect(file.bytes).toBe(bytes.byteLength);
    await expect(auditOf(file.id)).resolves.toMatchObject([
      { action: "media.upload", actorId: admin.userId },
    ]);
  });

  it("refuses strangers, other sites and unknown folders", async () => {
    const body = await photo();
    const foreign = uploadRequest(body, { "sec-fetch-site": "cross-site" });
    expect((await uploadMedia(foreign)).status).toBe(403);
    expect((await uploadMedia(uploadRequest(body, {}, "../x"))).status).toBe(400);
    actAs(undefined);
    expect((await uploadMedia(uploadRequest(body))).status).toBe(401);
    for (const { cookie } of [customer, adminWithout2fa]) {
      actAs(cookie);
      expect((await uploadMedia(uploadRequest(body))).status).toBeGreaterThanOrEqual(401);
    }
  });

  it("refuses what is not a photo and leaves no trace of it", async () => {
    const before = await db.mediaFile.count();
    const svg = await uploadMedia(
      uploadRequest(Buffer.from("<svg onload='alert(1)'/>"), { "content-type": "image/png" }),
    );
    expect(svg.status).toBe(415);
    await expect(svg.json()).resolves.toEqual({ error: "unsupported_type" });
    const half = (await photo()).subarray(0, 200);
    expect((await uploadMedia(uploadRequest(half))).status).toBe(422);
    const huge = uploadRequest(await photo(), { "content-length": String(11 * 1024 * 1024) });
    expect((await uploadMedia(huge)).status).toBe(413);
    await expect(db.mediaFile.count()).resolves.toBe(before);
  });

  it("answers 404 to an address that is not a photo of the shop", async () => {
    for (const url of ["/media/products/..%2f..%2f.env", "/media/private/x.webp"]) {
      expect((await read(url)).status).toBe(404);
    }
    expect((await read(`/media/products/${"0".repeat(32)}.webp`)).status).toBe(404);
  });
});

describe("photos nothing uses", () => {
  const later = () => new Date(Date.now() + unusedMediaMs + 60_000);

  it("go away after a day, file and row, and used ones stay", async () => {
    const unused = await upload();
    const used = await upload();
    const tile = await upload();
    const product = await createProduct({ deletedAt: new Date() });
    await db.productImage.create({
      data: { productId: product.id, url: used.url, alt: "Zdjęcie" },
    });
    await db.category.update({ where: { id: categoryId }, data: { imageUrl: tile.url } });

    await removeUnusedMedia();
    expect((await read(unused.url)).status).toBe(200);

    await expect(removeUnusedMedia(later())).resolves.toBeGreaterThanOrEqual(1);
    expect((await read(unused.url)).status).toBe(404);
    expect((await read(used.url)).status).toBe(200);
    expect((await read(tile.url)).status).toBe(200);
    await db.category.update({ where: { id: categoryId }, data: { imageUrl: null } });
  });

  it("are kept for the next run when the storage fails", async () => {
    const { url } = await upload();
    const storage = await getStorage();
    vi.spyOn(storage, "remove").mockRejectedValue(new Error("storage down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(removeUnusedMedia(later())).resolves.toBe(0);
    await expect(db.mediaFile.count({ where: { key: mediaKeyOf(url)! } })).resolves.toBe(1);
    // The file may already be gone, so no form can take it any more.
    await db.$transaction(async (tx) => {
      await expect(lockMediaFiles(tx, [url], "products")).resolves.toBe(false);
    });
    vi.restoreAllMocks();
    await expect(removeUnusedMedia(later())).resolves.toBeGreaterThanOrEqual(1);
  });

  it("are not removed while a form that uses them is being saved", async () => {
    const { url } = await upload();
    const product = await createProduct();
    let cleanup: Promise<number> | undefined;
    await db.$transaction(async (tx) => {
      await expect(lockMediaFiles(tx, [url], "products")).resolves.toBe(true);
      cleanup = removeUnusedMedia(later());
      await new Promise((resolve) => setTimeout(resolve, 300));
      await tx.productImage.create({ data: { productId: product.id, url, alt: "Zdjęcie" } });
    });
    await cleanup;
    expect((await read(url)).status).toBe(200);
    await expect(db.mediaFile.count({ where: { key: mediaKeyOf(url)! } })).resolves.toBe(1);
  });

  it("cannot be used by a form once they are gone, nor can an address from elsewhere", async () => {
    const { url } = await upload();
    await removeUnusedMedia(later());
    await db.$transaction(async (tx) => {
      await expect(lockMediaFiles(tx, [url], "products")).resolves.toBe(false);
      await expect(lockMediaFiles(tx, ["https://example.com/a.webp"], "products")).resolves.toBe(
        false,
      );
      await expect(lockMediaFiles(tx, [], "products")).resolves.toBe(true);
    });
  });
});
