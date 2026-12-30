import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  userId: null as string | null,
  headers: new Headers({ "x-forwarded-for": "203.0.113.40" }),
}));

// Server Actions read the request and the session through Next.js APIs that only exist inside
// Next.js; the session is whatever user the test is acting as.
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
  headers: async () => request.headers,
}));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () =>
    request.userId
      ? {
          user: { id: request.userId, email: "x@example.com", role: "CUSTOMER" },
          session: { id: "s", token: "t", createdAt: new Date() },
        }
      : null,
}));

import {
  ConsentType,
  OrderStatus,
  PaymentMethod,
  ProductAvailability,
  ProductStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import {
  addPickupPointAction,
  makeDefaultAction,
  removeSavedAction,
  saveAddressAction,
  saveCompanyAction,
  saveProfileAction,
} from "@/lib/account/actions";
import { accountWriteRule } from "@/lib/account/guard";
import { listAccountOrders } from "@/lib/account/orders";
import { reorderIntoCart } from "@/lib/account/reorder";
import { savedItemLimit } from "@/lib/account/saved-data";
import { emailHmac, hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { createOrder } from "@/lib/orders/create-order";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { checkoutSchema, type CheckoutInput } from "@/lib/validation/checkout";

const prefix = "account-test";
const emailDomain = "account-test.example.com";
const users = { a: "", b: "" };
const products = { ready: "", paused: "", limited: "" };

const address = (street = "Prosta 1") => ({
  label: "",
  name: "Jan Testowy",
  phone: "",
  address: { street, postalCode: "00-001", city: "Warszawa" },
});
const company = (nip = "5261040828") => ({
  nip,
  companyName: "Firma Testowa",
  address: { street: "Firmowa 2", postalCode: "30-001", city: "Kraków" },
});

const actAs = (key: keyof typeof users | null) => {
  request.userId = key ? users[key] : null;
};

async function removeFixtures() {
  const orders = await db.order.findMany({
    where: { email: { endsWith: emailDomain } },
    select: { id: true },
  });
  const orderIds = orders.map((order) => order.id);
  await db.consent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.notification.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.payment.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.order.deleteMany({ where: { id: { in: orderIds } } });
  await db.cart.deleteMany({ where: { user: { email: { endsWith: emailDomain } } } });
  await db.cart.deleteMany({
    where: { items: { some: { product: { slug: { startsWith: prefix } } } } },
  });
  await db.user.deleteMany({ where: { email: { endsWith: emailDomain } } });
  await db.priceHistory.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "account:" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "checkout:" } } });
}

async function createUser(key: keyof typeof users) {
  const id = randomUUID();
  await db.user.create({
    data: { id, name: `User ${key}`, email: `${key}.${id}@${emailDomain}`, emailVerified: true },
  });
  users[key] = id;
}

async function createProduct(
  key: keyof typeof products,
  data: Partial<{ salesPaused: boolean; maxQuantityPerOrder: number }> = {},
) {
  const category = await db.category.upsert({
    where: { slug: prefix },
    update: {},
    create: { slug: prefix, name: "Account test" },
  });
  const product = await db.product.create({
    data: {
      slug: `${prefix}-${key}`,
      sku: `ACCOUNT-TEST-${key.toUpperCase()}`,
      name: `Account test ${key}`,
      description: "Account test",
      priceGross: 2000,
      status: ProductStatus.ACTIVE,
      availability: ProductAvailability.READY,
      categoryId: category.id,
      ...data,
    },
  });
  await rebuildPriceTimeline(product.id, new Date(Date.now() - 2 * 86_400_000));
  products[key] = product.id;
}

async function makeCart(items: { product: keyof typeof products; quantity: number }[]) {
  const cart = await db.cart.create({
    data: {
      expiresAt: new Date(Date.now() + 86_400_000),
      items: {
        create: items.map((item) => ({
          productId: products[item.product],
          quantity: item.quantity,
        })),
      },
    },
  });
  return cart.id;
}

function checkout(overrides: Partial<CheckoutInput> = {}) {
  return checkoutSchema.parse({
    contact: {
      name: "Jan Testowy",
      email: `buyer.${randomUUID()}@${emailDomain}`,
      phone: "600100200",
    },
    shipping: { carrier: ShippingCarrier.INPOST_LOCKER, pickupPointId: "MCK01A" },
    payment: { method: PaymentMethod.BANK_TRANSFER },
    invoice: { wantsInvoice: false },
    consents: { terms: true, privacy: true },
    ...overrides,
  });
}

async function placeOrder(userId: string | null, overrides: Partial<CheckoutInput> = {}) {
  const cartId = await makeCart([
    { product: "ready", quantity: 2 },
    { product: "paused", quantity: 1 },
  ]);
  // The paused product is only in the order history; the cart would refuse it at checkout.
  await db.product.update({ where: { id: products.paused }, data: { salesPaused: false } });
  const result = await createOrder({ data: checkout(overrides), cartId, userId });
  await db.product.update({ where: { id: products.paused }, data: { salesPaused: true } });
  if (!result.ok) throw new Error(`order failed: ${result.error}`);
  return result.order;
}

beforeAll(async () => {
  await removeFixtures();
  for (const [carrier, name, priceGross] of [
    [ShippingCarrier.INPOST_LOCKER, "InPost Paczkomat", 1599],
    [ShippingCarrier.INPOST_COURIER, "Kurier InPost", 1899],
    [ShippingCarrier.DPD, "DPD", 1999],
  ] as const) {
    await db.shippingMethod.upsert({
      where: { carrier },
      update: {},
      create: { carrier, name, priceGross },
    });
  }
  await createUser("a");
  await createUser("b");
  await createProduct("ready");
  await createProduct("paused", { salesPaused: true });
  await createProduct("limited", { maxQuantityPerOrder: 2 });
});

beforeEach(async () => {
  actAs(null);
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "account:" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "checkout:" } } });
  await db.address.deleteMany({ where: { userId: { in: Object.values(users) } } });
  await db.companyProfile.deleteMany({ where: { userId: { in: Object.values(users) } } });
  await db.savedPickupPoint.deleteMany({ where: { userId: { in: Object.values(users) } } });
});

afterAll(removeFixtures);

describe("account actions", () => {
  it("refuse a request without a session", async () => {
    expect(await saveAddressAction(null, address())).toEqual({ ok: false, error: "unauthorized" });
    expect(await removeSavedAction("address", "x")).toEqual({ ok: false, error: "unauthorized" });
    expect(await db.address.count({ where: { userId: { in: Object.values(users) } } })).toBe(0);
  });

  it("never read or change another customer's saved data (IDOR)", async () => {
    actAs("a");
    expect(await saveAddressAction(null, address())).toEqual({ ok: true });
    expect(await saveCompanyAction(null, company())).toEqual({ ok: true });
    expect(await addPickupPointAction({ carrier: "INPOST_LOCKER", pointId: "MCK01A" })).toEqual({
      ok: true,
    });
    const own = {
      address: await db.address.findFirstOrThrow({ where: { userId: users.a } }),
      company: await db.companyProfile.findFirstOrThrow({ where: { userId: users.a } }),
      pickup: await db.savedPickupPoint.findFirstOrThrow({ where: { userId: users.a } }),
    };

    actAs("b");
    const notFound = { ok: false, error: "not_found" };
    expect(await saveAddressAction(own.address.id, address("Cudza 9"))).toEqual(notFound);
    expect(await saveCompanyAction(own.company.id, company("7740001454"))).toEqual(notFound);
    for (const [kind, row] of Object.entries(own)) {
      expect(await removeSavedAction(kind, row.id)).toEqual(notFound);
      expect(await makeDefaultAction(kind, row.id)).toEqual(notFound);
    }

    expect(await db.address.findUniqueOrThrow({ where: { id: own.address.id } })).toEqual(
      own.address,
    );
    expect(await db.companyProfile.findUniqueOrThrow({ where: { id: own.company.id } })).toEqual(
      own.company,
    );
    expect(await db.savedPickupPoint.count({ where: { id: own.pickup.id } })).toBe(1);
  });

  it("validates input on the server", async () => {
    actAs("a");
    const invalid = { ok: false, error: "invalid_input" };
    expect(
      await saveAddressAction(null, {
        ...address(),
        address: { street: "", postalCode: "1", city: "" },
      }),
    ).toEqual(invalid);
    expect(await saveCompanyAction(null, company("1234567890"))).toEqual(invalid);
    expect(await removeSavedAction("user", "x")).toEqual(invalid);
    expect(await saveProfileAction({ name: "J", phone: "" })).toEqual(invalid);
  });

  it("keeps exactly one default and moves it after a removal", async () => {
    actAs("a");
    await saveAddressAction(null, address("Pierwsza 1"));
    await saveAddressAction(null, address("Druga 2"));
    const [first, second] = await db.address.findMany({
      where: { userId: users.a },
      orderBy: { createdAt: "asc" },
    });
    expect([first?.isDefault, second?.isDefault]).toEqual([true, false]);

    expect(await makeDefaultAction("address", second!.id)).toEqual({ ok: true });
    expect(
      (await db.address.findMany({ where: { userId: users.a, isDefault: true } })).map((a) => a.id),
    ).toEqual([second!.id]);

    expect(await removeSavedAction("address", second!.id)).toEqual({ ok: true });
    expect(await db.address.findUniqueOrThrow({ where: { id: first!.id } })).toMatchObject({
      isDefault: true,
    });
  });

  it("stops at the limit and refuses a NIP or pickup point saved twice", async () => {
    actAs("a");
    for (let index = 0; index < savedItemLimit; index++) {
      expect(await saveAddressAction(null, address(`Ulica ${index + 1}`))).toEqual({ ok: true });
    }
    expect(await saveAddressAction(null, address("Jedenasta 11"))).toEqual({
      ok: false,
      error: "limit_reached",
    });

    expect(await saveCompanyAction(null, company())).toEqual({ ok: true });
    expect(await saveCompanyAction(null, company())).toEqual({ ok: false, error: "duplicate" });
    expect(await addPickupPointAction({ carrier: "INPOST_LOCKER", pointId: "MCK01A" })).toEqual({
      ok: true,
    });
    expect(await addPickupPointAction({ carrier: "INPOST_LOCKER", pointId: "MCK01A" })).toEqual({
      ok: false,
      error: "duplicate",
    });
  });

  it("takes the pickup point snapshot from the broker, not from the browser", async () => {
    actAs("a");
    expect(await addPickupPointAction({ carrier: "INPOST_LOCKER", pointId: "NOPE404" })).toEqual({
      ok: false,
      error: "pickup_point_not_found",
    });
    await addPickupPointAction({ carrier: "INPOST_LOCKER", pointId: "MCK01A", name: "Fake" });
    const saved = await db.savedPickupPoint.findFirstOrThrow({ where: { userId: users.a } });
    expect(saved.provider).toBe("mock");
    expect(saved.point).toMatchObject({ id: "MCK01A" });
    expect((saved.point as { name: string }).name).not.toBe("Fake");
  });

  it("rate-limits changes per account", async () => {
    actAs("a");
    await db.rateLimit.create({
      data: {
        key: `account:address:user:${hmacSha256(users.a)}`,
        count: accountWriteRule.limit,
        resetAt: new Date(Date.now() + accountWriteRule.windowMs),
      },
    });
    expect(await saveAddressAction(null, address())).toEqual({ ok: false, error: "rate_limited" });
    // Another customer has their own counter.
    actAs("b");
    expect(await saveAddressAction(null, address())).toEqual({ ok: true });
  });

  it("updates the profile of the signed-in customer only", async () => {
    actAs("b");
    expect(await saveProfileAction({ name: "Anna Nowak", phone: "+48 600 200 300" })).toEqual({
      ok: true,
    });
    expect(await db.user.findUniqueOrThrow({ where: { id: users.b } })).toMatchObject({
      name: "Anna Nowak",
      phone: "600200300",
    });
    expect((await db.user.findUniqueOrThrow({ where: { id: users.a } })).name).toBe("User a");
  });
});

describe("account orders", () => {
  it("lists only the customer's own orders and reorders only those", async () => {
    const own = await placeOrder(users.a);
    await placeOrder(users.b);

    const { orders } = await listAccountOrders(users.a, 1);
    expect(orders.map((order) => order.number)).toEqual([own.number]);
    expect(orders[0]).toMatchObject({
      status: OrderStatus.NEW,
      canReorder: true,
      progress: { kind: "steps" },
    });

    const cartId = await makeCart([]);
    expect(await reorderIntoCart(users.b, own.number, cartId)).toEqual({
      ok: false,
      error: "not_found",
    });
    expect(await db.cartItem.count({ where: { cartId } })).toBe(0);
  });

  it("puts buyable products back, skips paused ones and stops at the limit", async () => {
    const order = await placeOrder(users.a);
    await db.product.update({ where: { id: products.ready }, data: { maxQuantityPerOrder: 3 } });
    const cartId = await makeCart([{ product: "ready", quantity: 2 }]);

    const outcome = await reorderIntoCart(users.a, order.number, cartId);
    await db.product.update({ where: { id: products.ready }, data: { maxQuantityPerOrder: 10 } });

    expect(outcome).toEqual({
      ok: true,
      added: 1,
      skipped: ["Account test paused"],
      clamped: true,
    });
    const items = await db.cartItem.findMany({ where: { cartId } });
    expect(items).toEqual([expect.objectContaining({ productId: products.ready, quantity: 3 })]);
  });
});

describe("checkout for a signed-in customer", () => {
  it("saves the address, the pickup point and the company only when asked", async () => {
    const courier = {
      carrier: ShippingCarrier.DPD,
      address: { street: "Kurierska 2", postalCode: "30-001", city: "Kraków" },
    } as const;
    const invoice = { wantsInvoice: true, ...company() } as const;

    await placeOrder(users.a, { shipping: courier, invoice });
    expect(await db.address.count({ where: { userId: users.a } })).toBe(0);
    expect(await db.companyProfile.count({ where: { userId: users.a } })).toBe(0);

    const save = { address: true, pickupPoint: true, company: true };
    await placeOrder(users.a, { shipping: courier, invoice, save });
    // The same data again is not stored twice.
    await placeOrder(users.a, { shipping: courier, invoice, save });
    await placeOrder(users.a, { save });

    expect(await db.address.findMany({ where: { userId: users.a } })).toEqual([
      expect.objectContaining({
        name: "Jan Testowy",
        phone: "600100200",
        street: "Kurierska 2",
        isDefault: true,
      }),
    ]);
    expect(await db.companyProfile.findMany({ where: { userId: users.a } })).toEqual([
      expect.objectContaining({ nip: "5261040828", isDefault: true }),
    ]);
    expect(await db.savedPickupPoint.findMany({ where: { userId: users.a } })).toEqual([
      expect.objectContaining({ pointId: "MCK01A", isDefault: true }),
    ]);
  });

  it("ignores the save boxes for a guest", async () => {
    await placeOrder(null, { save: { address: true, pickupPoint: true, company: true } });
    expect(
      await db.savedPickupPoint.count({ where: { userId: { in: Object.values(users) } } }),
    ).toBe(0);
  });

  it("pseudonymises the consents and records the newsletter on the account", async () => {
    const email = `consent.${randomUUID()}@${emailDomain}`;
    const order = await placeOrder(users.b, {
      contact: { name: "Jan Testowy", email, phone: "600100200" },
      consents: { terms: true, privacy: true, newsletter: true },
    });
    const consents = await db.consent.findMany({ where: { orderId: order.id } });
    expect(consents.map((consent) => consent.type).sort()).toEqual([
      ConsentType.NEWSLETTER,
      ConsentType.PRIVACY,
      ConsentType.TERMS,
    ]);
    const account = await db.user.findUniqueOrThrow({ where: { id: users.b } });
    expect(account.marketingConsent).toBe(true);
    for (const consent of consents) {
      // The newsletter goes to the address of the account, whatever this order was placed with.
      const address = consent.type === ConsentType.NEWSLETTER ? account.email : email;
      expect(consent.emailHmac).toBe(emailHmac(address));
      expect(JSON.stringify(consent)).not.toContain(email);
      expect(JSON.stringify(consent)).not.toContain(account.email);
    }
  });
});
