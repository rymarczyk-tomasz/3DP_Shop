import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PaymentMethod,
  ProductAvailability,
  ProductStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import * as passwordCheck from "@/lib/auth/password-check";
import { cartCookieConfig, createCartToken, hashCartToken } from "@/lib/cart/cart-cookie";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import {
  captureAuthEmails,
  errorOf,
  mergeCookies,
  openLink,
  removeUsers,
  signIn,
  signUp,
} from "./helpers/auth";

const domain = "auth-effects.example.com";
const prefix = "auth-effects";
const password = "Effects-password-long-1";
let counter = 0;
let sent: ReturnType<typeof captureAuthEmails>;
const productIds: string[] = [];

async function cleanup() {
  await db.order.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
  await db.cart.deleteMany({
    where: { items: { some: { product: { slug: { startsWith: prefix } } } } },
  });
  await removeUsers(`@${domain}`);
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
}

beforeAll(async () => {
  await cleanup();
  const category = await db.category.create({ data: { slug: prefix, name: "Auth effects" } });
  for (const [key, max] of [
    ["a", 3],
    ["b", 10],
  ] as const) {
    const product = await db.product.create({
      data: {
        slug: `${prefix}-${key}`,
        sku: `AUTH-EFFECTS-${key.toUpperCase()}`,
        name: `Auth effects ${key}`,
        description: "Auth effects",
        priceGross: 1000,
        status: ProductStatus.ACTIVE,
        availability: ProductAvailability.READY,
        maxQuantityPerOrder: max,
        categoryId: category.id,
      },
    });
    productIds.push(product.id);
  }
});
afterAll(cleanup);

beforeEach(async () => {
  vi.restoreAllMocks();
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
});

async function customer({
  verify = true,
  email = `effects.${++counter}.${Date.now()}@${domain}`,
} = {}) {
  await signUp(email, password);
  if (verify) await openLink(sent.verify.find((mail) => mail.to === email)!.url);
  return email;
}

async function guestCart(items: { product: number; quantity: number }[]) {
  const token = createCartToken();
  await db.cart.create({
    data: {
      tokenHash: hashCartToken(token),
      expiresAt: new Date(Date.now() + 86_400_000),
      items: {
        create: items.map((item) => ({
          productId: productIds[item.product]!,
          quantity: item.quantity,
        })),
      },
    },
  });
  return `${cartCookieConfig().name}=${token}`;
}

function guestOrder(email: string) {
  return db.order.create({
    data: {
      accessTokenHash: randomBytes(32).toString("hex"),
      accessTokenExpiresAt: new Date(Date.now() + 86_400_000),
      email,
      emailHmac: emailHmac(email),
      phone: "600100200",
      customerName: "Jan Testowy",
      shippingCarrier: ShippingCarrier.INPOST_LOCKER,
      shippingName: "InPost Paczkomat",
      shippingGross: 0,
      shippingVatRate: 23,
      itemsGross: 1000,
      totalGross: 1000,
      estimatedDispatchDays: 2,
      paymentMethod: PaymentMethod.BANK_TRANSFER,
    },
  });
}

describe("new device e-mail", () => {
  it("remembers the first device, stays quiet on it and writes about another one", async () => {
    const email = await customer();

    const first = await signIn(email, password);
    expect(sent.newDevice).toHaveLength(0);
    const deviceCookie = first.setCookies.find((cookie) => /(^|-)device=/.test(cookie));
    expect(deviceCookie).toMatch(/HttpOnly/i);
    const device = deviceCookie!.split(";")[0]!;

    await signIn(email, password, { cookie: device });
    expect(sent.newDevice).toHaveLength(0);

    await signIn(email, password, {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1",
    });
    expect(sent.newDevice).toEqual([email]);

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const devices = await db.knownDevice.findMany({ where: { userId: user.id } });
    expect(devices).toHaveLength(2);
    // Only a keyed hash, never the cookie value.
    expect(devices.every((row) => !device.includes(row.deviceHash))).toBe(true);
  });
});

describe("sign-in from a known device", () => {
  it("works while a stranger uses up the attempts of the account, with a limit of its own", async () => {
    const email = await customer();
    const { cookie } = await signIn(email, password);
    const device = cookie.split("; ").find((pair) => /(^|-)device=/.test(pair))!;
    for (let i = 0; i < 6; i += 1) await errorOf(signIn(email, "Wrong-password-123"));
    await expect(errorOf(signIn(email, password))).resolves.toMatchObject({ status: 429 });
    await expect(signIn(email, password, { cookie: device })).resolves.toBeTruthy();

    // Another account's device is no way around the limit.
    const { cookie: other } = await signIn(await customer(), password);
    await expect(errorOf(signIn(email, password, { cookie: other }))).resolves.toMatchObject({
      status: 429,
    });
    for (let i = 0; i < 4; i += 1) {
      await errorOf(signIn(email, "Wrong-password-123", { cookie: device }));
    }
    await expect(errorOf(signIn(email, password, { cookie: device }))).resolves.toMatchObject({
      status: 429,
    });
  });
});

describe("guest cart at sign-in", () => {
  it("turns the guest cart into the account cart and clears the cookie", async () => {
    const email = await customer();
    const cart = await guestCart([{ product: 0, quantity: 2 }]);

    const { setCookies } = await signIn(email, password, { cookie: cart });

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const accountCart = await db.cart.findUniqueOrThrow({
      where: { userId: user.id },
      include: { items: true },
    });
    expect(accountCart).toMatchObject({ tokenHash: null, expiresAt: null });
    expect(accountCart.items).toMatchObject([{ productId: productIds[0], quantity: 2 }]);
    expect(setCookies.some((cookie) => cookie.startsWith(`${cartCookieConfig().name}=;`))).toBe(
      true,
    );
  });

  it("merges into an existing account cart up to the product limit", async () => {
    const email = await customer();
    await signIn(email, password, { cookie: await guestCart([{ product: 0, quantity: 2 }]) });
    const second = await guestCart([
      { product: 0, quantity: 2 },
      { product: 1, quantity: 1 },
    ]);

    await signIn(email, password, { cookie: mergeCookies(second) });

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const items = await db.cartItem.findMany({
      where: { cart: { userId: user.id } },
      orderBy: { quantity: "desc" },
    });
    expect(items.map((item) => [item.productId, item.quantity])).toEqual([
      [productIds[0], 3],
      [productIds[1], 1],
    ]);
    await expect(
      db.cart.count({ where: { userId: null, items: { some: { productId: productIds[1] } } } }),
    ).resolves.toBe(0);
  });
});

describe("guest orders at sign-in", () => {
  it("joins orders of the same e-mail to a confirmed account", async () => {
    const email = await customer();
    const order = await guestOrder(email.toUpperCase());

    await signIn(email, password);

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      userId: user.id,
    });
  });

  it("takes no orders of an address that only looks alike", async () => {
    // "_" and "%" are wildcards of LIKE and allowed in an address.
    const tag = Date.now();
    const email = `jan_kowalski.${tag}@${domain}`;
    await customer({ email });
    const order = await guestOrder(`jan.kowalski.${tag}@${domain}`);

    await signIn(email, password);

    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      userId: null,
    });
  });

  it("leaves orders alone while the account's e-mail is unconfirmed", async () => {
    const email = await customer({ verify: false });
    const order = await guestOrder(email);
    const { attachGuestOrders } = await import("@/lib/auth/sign-in-effects");
    const user = await db.user.findUniqueOrThrow({ where: { email } });

    await expect(attachGuestOrders(user)).resolves.toBe(0);
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      userId: null,
    });
  });
});

describe("retention of sign-in data", () => {
  it("drops devices unused for 180 days and expired sessions", async () => {
    const email = await customer();
    await signIn(email, password);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const day = 24 * 60 * 60 * 1000;
    await db.knownDevice.updateMany({
      where: { userId: user.id },
      data: { lastSeenAt: new Date(Date.now() - 181 * day) },
    });
    await db.session.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const { runRetention } = await import("@/lib/cron/retention");
    await runRetention();

    await expect(db.knownDevice.count({ where: { userId: user.id } })).resolves.toBe(0);
    await expect(db.session.count({ where: { userId: user.id } })).resolves.toBe(0);
  });
});
