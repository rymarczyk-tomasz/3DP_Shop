import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  cookies: new Map<string, { value: string; options: unknown }>(),
  headers: new Headers({ "x-forwarded-for": "203.0.113.10" }),
}));

// Server Actions read the request through next/headers, which only exists inside Next.js.
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const cookie = request.cookies.get(name);
      return cookie ? { name, value: cookie.value } : undefined;
    },
    set: (name: string, value: string, options: unknown) => {
      request.cookies.set(name, { value, options });
    },
  }),
  headers: async () => request.headers,
}));

const account = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => (account.id ? { user: { id: account.id } } : null),
}));

import { DiscountType, ProductAvailability, ProductStatus } from "@/generated/prisma/enums";
import {
  addToCart,
  applyDiscountCode,
  removeDiscountCode,
  removeFromCart,
  updateCartQuantity,
} from "@/lib/cart/actions";
import { hashCartToken } from "@/lib/cart/cart-cookie";
import { findCartId } from "@/lib/cart/cart-store";
import { loadCartView } from "@/lib/cart/cart-view";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { consumeRateLimit } from "@/lib/rate-limit";

const prefix = "cart-test";
const cookieName = "__Host-cart";
const products: Record<"ready" | "paused" | "limited" | "hidden" | "sale", string> = {
  ready: "",
  paused: "",
  limited: "",
  hidden: "",
  sale: "",
};

async function removeFixtures() {
  await db.user.deleteMany({ where: { id: `${prefix}-user` } });
  await db.cart.deleteMany({
    where: { items: { some: { product: { slug: { startsWith: prefix } } } } },
  });
  await db.cart.deleteMany({ where: { items: { none: {} }, userId: null } });
  await db.priceHistory.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
  await db.discountCode.deleteMany({ where: { code: { startsWith: "CARTTEST" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "discount-code:" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: `${prefix}:` } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "cart:" } } });
}

async function createProduct(
  key: keyof typeof products,
  data: Partial<{
    status: ProductStatus;
    salesPaused: boolean;
    maxQuantityPerOrder: number;
    salePriceGross: number;
  }> = {},
) {
  const category = await db.category.upsert({
    where: { slug: prefix },
    update: {},
    create: { slug: prefix, name: "Cart test" },
  });
  const product = await db.product.create({
    data: {
      slug: `${prefix}-${key}`,
      sku: `CART-TEST-${key.toUpperCase()}`,
      name: `Cart test ${key}`,
      description: "Cart test",
      priceGross: 5000,
      status: ProductStatus.ACTIVE,
      availability: ProductAvailability.READY,
      categoryId: category.id,
      ...data,
      ...(data.salePriceGross ? { saleStartsAt: new Date(Date.now() - 86_400_000) } : {}),
    },
  });
  await rebuildPriceTimeline(product.id, new Date(Date.now() - 2 * 86_400_000));
  products[key] = product.id;
}

const cartToken = () => request.cookies.get(cookieName)?.value;

async function cartItems() {
  const cartId = await findCartId();
  if (!cartId) return [];
  return db.cartItem.findMany({
    where: { cartId },
    orderBy: { productId: "asc" },
    select: { productId: true, quantity: true },
  });
}

beforeAll(async () => {
  await removeFixtures();
  await createProduct("ready");
  await createProduct("paused", { salesPaused: true });
  await createProduct("limited", { maxQuantityPerOrder: 3 });
  await createProduct("hidden", { status: ProductStatus.HIDDEN });
  await createProduct("sale", { salePriceGross: 4000 });
  await db.discountCode.createMany({
    data: [
      { code: "CARTTEST10", type: DiscountType.PERCENT, value: 10 },
      {
        code: "CARTTESTOLD",
        type: DiscountType.PERCENT,
        value: 10,
        endsAt: new Date(Date.UTC(2020, 0, 1)),
      },
      { code: "CARTTESTFULL", type: DiscountType.AMOUNT, value: 500, maxUses: 1, usedCount: 1 },
    ],
  });
});

beforeEach(async () => {
  request.cookies.clear();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "discount-code:" } } });
});

afterAll(removeFixtures);

describe("addToCart", () => {
  it("creates a guest cart behind a __Host- cookie and stores only the token hash", async () => {
    expect(await addToCart({ productId: products.ready, quantity: 2 })).toEqual({
      ok: true,
      itemCount: 2,
    });

    const cookie = request.cookies.get(cookieName);
    expect(cookie?.options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });
    const token = cartToken();
    expect(token).toBeDefined();
    const cart = await db.cart.findUnique({ where: { tokenHash: hashCartToken(token ?? "") } });
    expect(cart?.tokenHash).not.toBe(token);
    expect(cart?.expiresAt?.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });

  it("adds to the quantity already in the cart", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    expect(await addToCart({ productId: products.ready, quantity: 2 })).toEqual({
      ok: true,
      itemCount: 3,
    });
    expect(await cartItems()).toEqual([{ productId: products.ready, quantity: 3 }]);
  });

  it("refuses a paused product", async () => {
    expect(await addToCart({ productId: products.paused, quantity: 1 })).toEqual({
      ok: false,
      error: "sales_paused",
    });
  });

  it("refuses a hidden or unknown product", async () => {
    for (const productId of [products.hidden, "missing-product"]) {
      expect(await addToCart({ productId, quantity: 1 })).toEqual({
        ok: false,
        error: "not_found",
      });
    }
  });

  it("refuses to go over the product's limit and keeps the quantity", async () => {
    await addToCart({ productId: products.limited, quantity: 2 });
    expect(await addToCart({ productId: products.limited, quantity: 2 })).toEqual({
      ok: false,
      error: "quantity_limit",
      maxQuantity: 3,
    });
    expect(await cartItems()).toEqual([{ productId: products.limited, quantity: 2 }]);
  });

  it("rejects invalid input", async () => {
    expect(await addToCart({ productId: products.ready, quantity: 0 })).toEqual({
      ok: false,
      error: "invalid_input",
    });
  });

  it("starts a new cart when the old one has expired", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    const oldId = await findCartId();
    await db.cart.update({
      where: { id: oldId ?? "" },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    expect(await findCartId()).toBeNull();
    await addToCart({ productId: products.ready, quantity: 1 });
    expect(await findCartId()).not.toBe(oldId);
  });
});

describe("updateCartQuantity and removeFromCart", () => {
  it("changes the quantity within the limit", async () => {
    await addToCart({ productId: products.limited, quantity: 1 });
    expect(await updateCartQuantity({ productId: products.limited, quantity: 3 })).toEqual({
      ok: true,
      itemCount: 3,
    });
    expect(await updateCartQuantity({ productId: products.limited, quantity: 4 })).toEqual({
      ok: false,
      error: "quantity_limit",
      maxQuantity: 3,
    });
  });

  it("refuses to change a line that is not in the cart", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    expect(await updateCartQuantity({ productId: products.limited, quantity: 1 })).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("removes a line", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    await addToCart({ productId: products.limited, quantity: 1 });
    expect(await removeFromCart({ productId: products.ready })).toEqual({ ok: true, itemCount: 1 });
    expect(await cartItems()).toEqual([{ productId: products.limited, quantity: 1 }]);
  });

  it("reports an empty cart without a cookie", async () => {
    expect(await removeFromCart({ productId: products.ready })).toEqual({
      ok: false,
      error: "empty_cart",
    });
  });
});

describe("discount codes", () => {
  it("applies a valid code, case-insensitively, and keeps it on the cart", async () => {
    await addToCart({ productId: products.ready, quantity: 2 });
    expect(await applyDiscountCode({ code: " carttest10 " })).toEqual({ ok: true, itemCount: 2 });

    const { totals } = await loadCartView(await findCartId());
    expect(totals.discount).toMatchObject({ status: "applied", code: "CARTTEST10" });
    expect(totals).toMatchObject({ itemsGross: 10000, codeDiscountGross: 1000, totalGross: 9000 });
  });

  it("rejects expired, used up and unknown codes", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    expect(await applyDiscountCode({ code: "CARTTESTOLD" })).toMatchObject({ reason: "expired" });
    expect(await applyDiscountCode({ code: "CARTTESTFULL" })).toMatchObject({ reason: "used_up" });
    expect(await applyDiscountCode({ code: "CARTTESTNONE" })).toMatchObject({ reason: "unknown" });
    expect(await applyDiscountCode({ code: "bad code!" })).toMatchObject({ reason: "unknown" });

    const cart = await db.cart.findUnique({ where: { id: (await findCartId()) ?? "" } });
    expect(cart?.discountCode).toBeNull();
  });

  it("does not apply a code to a cart made only of products on sale", async () => {
    await addToCart({ productId: products.sale, quantity: 1 });
    expect(await applyDiscountCode({ code: "CARTTEST10" })).toMatchObject({
      error: "rejected",
      reason: "no_eligible_items",
    });
  });

  it("removes the code", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    await applyDiscountCode({ code: "CARTTEST10" });
    expect(await removeDiscountCode()).toEqual({ ok: true, itemCount: 1 });
    expect((await loadCartView(await findCartId())).totals.discount).toBeNull();
  });

  it("limits code attempts per cart", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(await applyDiscountCode({ code: "CARTTESTNONE" })).toMatchObject({
        error: "rejected",
      });
    }
    expect(await applyDiscountCode({ code: "CARTTEST10" })).toEqual({
      ok: false,
      error: "rate_limited",
    });
  });

  it("limits a script that fills carts, and nobody from another address", async () => {
    const ip = request.headers;
    request.headers = new Headers({ "x-forwarded-for": "203.0.113.77" });
    try {
      const key = `cart:new:${hmacSha256("203.0.113.77")}`;
      await db.rateLimit.create({
        data: { key, count: 100, resetAt: new Date(Date.now() + 60_000) },
      });
      const refused = { ok: false, error: "rate_limited" };
      expect(await addToCart({ productId: products.ready, quantity: 1 })).toEqual(refused);
      expect(request.cookies.size).toBe(0);
      // A customer who signs in behind the same address has a cart of the account.
      const user = await db.user.create({
        data: { id: `${prefix}-user`, name: "Test", email: `${prefix}@example.com` },
      });
      account.id = user.id;
      expect(await addToCart({ productId: products.ready, quantity: 1 })).toMatchObject({
        ok: true,
      });
      account.id = null;
      request.headers = ip;
      expect(await addToCart({ productId: products.ready, quantity: 1 })).toMatchObject({
        ok: true,
      });
      // With a cart only the changes count.
      request.headers = new Headers({ "x-forwarded-for": "203.0.113.77" });
      expect(await addToCart({ productId: products.ready, quantity: 1 })).toMatchObject({
        ok: true,
      });
      await db.rateLimit.updateMany({
        where: { key: key.replace(":new:", ":change:") },
        data: { count: 300 },
      });
      expect(await updateCartQuantity({ productId: products.ready, quantity: 1 })).toEqual(refused);
      expect(await removeFromCart({ productId: products.ready })).toEqual(refused);
    } finally {
      account.id = null;
      request.headers = ip;
    }
  });

  it("stores the address only as an HMAC", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    await applyDiscountCode({ code: "CARTTEST10" });
    const keys = (
      await db.rateLimit.findMany({ where: { key: { startsWith: "discount-code:ip:" } } })
    ).map((row) => row.key);
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toContain("203.0.113.10");
  });
});

describe("loadCartView", () => {
  it("drops products that left the shop and names them", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    await addToCart({ productId: products.limited, quantity: 1 });
    await db.product.update({
      where: { id: products.limited },
      data: { status: ProductStatus.HIDDEN },
    });

    try {
      const view = await loadCartView(await findCartId());
      expect(view.removedNames).toEqual(["Cart test limited"]);
      expect(view.totals.lines.map((line) => line.productId)).toEqual([products.ready]);
    } finally {
      await db.product.update({
        where: { id: products.limited },
        data: { status: ProductStatus.ACTIVE },
      });
    }
  });

  it("keeps a paused product in the cart and blocks checkout", async () => {
    await addToCart({ productId: products.ready, quantity: 1 });
    await db.product.update({ where: { id: products.ready }, data: { salesPaused: true } });

    try {
      const { totals } = await loadCartView(await findCartId());
      expect(totals.lines[0]).toMatchObject({ salesPaused: true });
      expect(totals.checkoutBlockers).toEqual(["sales_paused"]);
      expect(await updateCartQuantity({ productId: products.ready, quantity: 2 })).toEqual({
        ok: false,
        error: "sales_paused",
      });
    } finally {
      await db.product.update({ where: { id: products.ready }, data: { salesPaused: false } });
    }
  });
});

describe("consumeRateLimit", () => {
  const rule = { limit: 2, windowMs: 60_000 };
  const start = new Date(Date.UTC(2026, 10, 1, 12));

  it("allows requests up to the limit and then blocks until the window ends", async () => {
    const key = `${prefix}:window`;
    expect(await consumeRateLimit(key, rule, start)).toEqual({ allowed: true, retryAfterMs: 0 });
    expect(await consumeRateLimit(key, rule, start)).toEqual({ allowed: true, retryAfterMs: 0 });
    expect(await consumeRateLimit(key, rule, new Date(start.getTime() + 10_000))).toEqual({
      allowed: false,
      retryAfterMs: 50_000,
    });
    expect(await consumeRateLimit(key, rule, new Date(start.getTime() + 60_000))).toEqual({
      allowed: true,
      retryAfterMs: 0,
    });
  });

  it("counts parallel requests exactly", async () => {
    const key = `${prefix}:parallel`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () => consumeRateLimit(key, rule, start)),
    );
    expect(results.filter((result) => result.allowed)).toHaveLength(2);
  });
});
