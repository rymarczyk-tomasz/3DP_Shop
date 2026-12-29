import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  cookies: new Map<string, { value: string; options: unknown }>(),
  headers: new Headers({ "x-forwarded-for": "203.0.113.20" }),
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

import { POST as cronPost } from "@/app/api/cron/[job]/route";
import { GET as pickupPointsGet } from "@/app/api/pickup-points/route";
import { POST as pendingOrderPost } from "@/app/api/orders/pending/route";
import { POST as paymentWebhookPost } from "@/app/api/webhooks/payments/[provider]/route";
import {
  DiscountType,
  NotificationKind,
  NotificationStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductAvailability,
  ProductStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import { createCartToken, hashCartToken } from "@/lib/cart/cart-cookie";
import { placeOrder } from "@/lib/checkout/actions";
import { runRetention } from "@/lib/cron/retention";
import { currentLegalVersions } from "@/lib/legal/store";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { mockBlikSuccessCode } from "@/lib/integrations/mock/payments";
import { signMockJson } from "@/lib/integrations/mock/signature";
import { deliverNotification, orderNotifications } from "@/lib/notifications/orders";
import { orderNotificationKey } from "@/lib/notifications/keys";
import { retryNotifications } from "@/lib/notifications/retry";
import { retryPayment } from "@/lib/orders/actions";
import { readOrderAccessToken } from "@/lib/orders/access-token";
import { createOrder, type CreateOrderResult } from "@/lib/orders/create-order";
import { expireUnpaidOrders } from "@/lib/orders/expire";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import { checkPaymentOnOrderPage, reconcileOpenPayments } from "@/lib/orders/reconcile-payments";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { getOrderView } from "@/lib/orders/order-view";
import { startPayment } from "@/lib/orders/start-payment";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { freeShippingThresholdKey } from "@/lib/shipping/settings";
import { checkoutSchema, type CheckoutInput } from "@/lib/validation/checkout";
import { createP24Fake, p24FakeConfig, signedP24Notification } from "../unit/helpers/p24-fake";

const prefix = "orders-test";
const codePrefix = "ORDERSTEST";
const emailDomain = "orders-test.example.com";
const mockSecret = "integration-tests-only-mock-secret";
const cronSecret = "integration-tests-only-cron-secret";
const thresholdGross = 100_000;
const minute = 60 * 1000;

const products: Record<"ready" | "sale" | "madeToOrder" | "paused" | "limited", string> = {
  ready: "",
  sale: "",
  madeToOrder: "",
  paused: "",
  limited: "",
};
let originalThreshold: unknown;
let lockerPriceGross = 0;
let emailCounter = 0;

const nextEmail = () => `Klient.${++emailCounter}.${Date.now()}@${emailDomain}`;

async function removeFixtures() {
  const orders = await db.order.findMany({
    where: { email: { endsWith: emailDomain } },
    select: { id: true },
  });
  const orderIds = orders.map((order) => order.id);
  await db.newsletterSubscriber.deleteMany({ where: { email: { endsWith: emailDomain } } });
  await db.consent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.notification.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.discountRedemption.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.payment.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.order.deleteMany({ where: { id: { in: orderIds } } });
  await db.webhookEvent.deleteMany({ where: { provider: { in: ["mock", "p24"] } } });
  await db.cart.deleteMany({
    where: { items: { some: { product: { slug: { startsWith: prefix } } } } },
  });
  await db.cart.deleteMany({ where: { items: { none: {} }, userId: null } });
  await db.priceHistory.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
  await db.discountCode.deleteMany({ where: { code: { startsWith: codePrefix } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "checkout:" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "payment-retry:" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "payment-check:" } } });
}

async function createProduct(
  key: keyof typeof products,
  data: Partial<{
    priceGross: number;
    salePriceGross: number;
    availability: ProductAvailability;
    leadTimeDays: number;
    salesPaused: boolean;
    maxQuantityPerOrder: number;
  }> = {},
) {
  const category = await db.category.upsert({
    where: { slug: prefix },
    update: {},
    create: { slug: prefix, name: "Orders test" },
  });
  const product = await db.product.create({
    data: {
      slug: `${prefix}-${key}`,
      sku: `ORDERS-TEST-${key.toUpperCase()}`,
      name: `Orders test ${key}`,
      description: "Orders test",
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

// Writes the cart straight to the database. Returns the id and the cookie token.
async function makeCart(
  items: { product: keyof typeof products; quantity: number }[],
  discountCode: string | null = null,
) {
  const token = createCartToken();
  const cart = await db.cart.create({
    data: {
      tokenHash: hashCartToken(token),
      expiresAt: new Date(Date.now() + 86_400_000),
      discountCode,
      items: {
        create: items.map((item) => ({
          productId: products[item.product],
          quantity: item.quantity,
        })),
      },
    },
  });
  return { cartId: cart.id, token };
}

function checkout(overrides: Partial<CheckoutInput> = {}) {
  return checkoutSchema.parse({
    contact: { name: "Jan Testowy", email: nextEmail(), phone: "600100200" },
    shipping: { carrier: ShippingCarrier.INPOST_LOCKER, pickupPointId: "MCK01A" },
    payment: { method: PaymentMethod.BANK_TRANSFER },
    invoice: { wantsInvoice: false },
    consents: { terms: true, privacy: true },
    ...overrides,
  });
}

function expectCreated(result: CreateOrderResult) {
  if (!result.ok) {
    throw new Error(`Expected an order, received ${result.error} (${result.discountReason})`);
  }
  return result.order;
}

async function placeWithCode(code: string, email: string) {
  const { cartId } = await makeCart([{ product: "ready", quantity: 1 }], code);
  return createOrder({
    data: checkout({ contact: { name: "Jan Testowy", email, phone: "600100200" } }),
    cartId,
    userId: null,
  });
}

function webhookRequest(event: Record<string, unknown>, secret = mockSecret) {
  const { body, headers } = signMockJson(event, secret);
  return new Request("http://localhost/api/webhooks/payments/mock", {
    method: "POST",
    body,
    headers,
  });
}

const mockParams = { params: Promise.resolve({ provider: "mock" }) };

// Starts an online payment and returns the external id the mock operator assigned.
async function startOnlinePayment() {
  const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
  const order = expectCreated(
    await createOrder({
      data: checkout({ payment: { method: PaymentMethod.ONLINE } }),
      cartId,
      userId: null,
    }),
  );
  const next = await startPayment({ orderId: order.id, accessToken: order.accessToken });
  expect(next.kind).toBe("redirect");
  const payment = await db.payment.findFirstOrThrow({ where: { orderId: order.id } });
  return { order, externalId: payment.externalId ?? "" };
}

beforeAll(async () => {
  await removeFixtures();
  const setting = await db.storeSetting.findUnique({ where: { key: freeShippingThresholdKey } });
  originalThreshold = setting?.value;
  await db.storeSetting.upsert({
    where: { key: freeShippingThresholdKey },
    update: { value: thresholdGross },
    create: { key: freeShippingThresholdKey, value: thresholdGross },
  });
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
  lockerPriceGross = (
    await db.shippingMethod.findUniqueOrThrow({ where: { carrier: ShippingCarrier.INPOST_LOCKER } })
  ).priceGross;

  await createProduct("ready", { priceGross: 3333 });
  await createProduct("sale", { priceGross: 6000, salePriceGross: 4500 });
  await createProduct("madeToOrder", {
    availability: ProductAvailability.MADE_TO_ORDER,
    leadTimeDays: 7,
  });
  await createProduct("paused", { salesPaused: true });
  await createProduct("limited", { maxQuantityPerOrder: 2 });
  await db.discountCode.createMany({
    data: [
      { code: `${codePrefix}10`, type: DiscountType.PERCENT, value: 10 },
      { code: `${codePrefix}FIRST`, type: DiscountType.PERCENT, value: 10, firstOrderOnly: true },
      { code: `${codePrefix}ONCE`, type: DiscountType.AMOUNT, value: 500, maxUsesPerCustomer: 1 },
      { code: `${codePrefix}SINGLE`, type: DiscountType.AMOUNT, value: 500, maxUses: 1 },
      { code: `${codePrefix}SHIP`, type: DiscountType.FREE_SHIPPING, value: 0 },
      { code: `${codePrefix}LATE`, type: DiscountType.AMOUNT, value: 300, maxUses: 1 },
    ],
  });
});

beforeEach(async () => {
  request.cookies.clear();
  vi.restoreAllMocks();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "checkout:" } } });
});

afterAll(async () => {
  await removeFixtures();
  if (originalThreshold === undefined) {
    await db.storeSetting.deleteMany({ where: { key: freeShippingThresholdKey } });
  } else {
    await db.storeSetting.update({
      where: { key: freeShippingThresholdKey },
      data: { value: originalThreshold as number },
    });
  }
});

describe("createOrder", () => {
  it("snapshots items, splits the discount across lines and stores only the token hash", async () => {
    const { cartId } = await makeCart(
      [
        { product: "ready", quantity: 3 },
        { product: "sale", quantity: 1 },
        { product: "madeToOrder", quantity: 1 },
      ],
      `${codePrefix}10`,
    );
    const data = checkout({
      consents: { terms: true, privacy: true, newsletter: true },
      invoice: {
        wantsInvoice: true,
        nip: "PL 123-456-32-18",
        companyName: "Firma Testowa sp. z o.o.",
        address: { street: "Testowa 1", postalCode: "00-001", city: "Warszawa" },
      },
    });
    const created = expectCreated(await createOrder({ data, cartId, userId: null }));

    const order = await db.order.findUniqueOrThrow({
      where: { id: created.id },
      include: { items: { orderBy: { sku: "asc" } }, events: true, discountRedemption: true },
    });
    // 3 × 33,33 + 50,00 = 149,99 zł takes the code; the sale item does not.
    expect(order.itemsGross).toBe(3 * 3333 + 4500 + 5000);
    expect(order.discountGross).toBe(1500);
    const sale = order.items.find((item) => item.sku === "ORDERS-TEST-SALE");
    expect(sale).toMatchObject({ unitGross: 4500, regularUnitGross: 6000, lineDiscountGross: 0 });
    expect(order.items.reduce((sum, item) => sum + item.lineDiscountGross, 0)).toBe(1500);
    for (const item of order.items) {
      expect(item.lineTotalGross).toBe(item.unitGross * item.quantity - item.lineDiscountGross);
    }

    expect(order.items.find((item) => item.sku === "ORDERS-TEST-MADETOORDER")?.availability).toBe(
      ProductAvailability.MADE_TO_ORDER,
    );
    expect(sale?.availability).toBe(ProductAvailability.READY);

    expect(order.estimatedDispatchDays).toBe(7);
    expect(order.shippingGross).toBe(lockerPriceGross);
    expect(order.totalGross).toBe(order.itemsGross - 1500 + lockerPriceGross);
    expect(order.number).toBeGreaterThan(1000);
    expect(order.email).toBe(data.contact.email);
    expect(order.pickupPoint).toMatchObject({ id: "MCK01A", address: { city: "Warszawa" } });
    expect(order.invoiceData).toMatchObject({ nip: "1234563218" });
    expect(order.paymentDeadlineAt?.getTime()).toBe(
      order.createdAt.getTime() + 3 * 24 * 60 * minute,
    );
    expect(order.events.map((event) => event.type)).toEqual(["CREATED"]);
    expect(order.discountRedemption).toMatchObject({ releasedAt: null });

    expect(order.accessTokenHash).not.toContain(created.accessToken);
    expect(readOrderAccessToken(order)).toBe(created.accessToken);
    await expect(findOrderIdByAccessToken(created.accessToken)).resolves.toBe(order.id);

    const consents = await db.consent.findMany({ where: { orderId: order.id } });
    expect(consents.map((consent) => consent.type).sort()).toEqual([
      "NEWSLETTER",
      "PRIVACY",
      "TERMS",
    ]);

    const cart = await db.cart.findUniqueOrThrow({
      where: { id: cartId },
      include: { items: true },
    });
    expect(cart.items).toEqual([]);
    expect(cart.discountCode).toBeNull();
  });

  it("ships for free once the total after discounts reaches the threshold, or with a code", async () => {
    await db.storeSetting.update({
      where: { key: freeShippingThresholdKey },
      data: { value: 5000 },
    });
    try {
      const { cartId } = await makeCart([{ product: "madeToOrder", quantity: 1 }]);
      const order = expectCreated(await createOrder({ data: checkout(), cartId, userId: null }));
      expect(order.totalGross).toBe(5000);
    } finally {
      await db.storeSetting.update({
        where: { key: freeShippingThresholdKey },
        data: { value: thresholdGross },
      });
    }

    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }], `${codePrefix}SHIP`);
    const order = expectCreated(await createOrder({ data: checkout(), cartId, userId: null }));
    expect(order.totalGross).toBe(3333);
  });

  it("stores a courier address and no pickup point", async () => {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    const data = checkout({
      shipping: {
        carrier: ShippingCarrier.DPD,
        address: { street: "Kurierska 2", postalCode: "30-001", city: "Kraków" },
      },
    });
    const created = expectCreated(await createOrder({ data, cartId, userId: null }));
    const order = await db.order.findUniqueOrThrow({ where: { id: created.id } });
    expect(order.shippingAddress).toEqual({
      street: "Kurierska 2",
      postalCode: "30-001",
      city: "Kraków",
      country: "PL",
    });
    expect(order.pickupPoint).toBeNull();
  });

  it("rejects an unknown pickup point before writing anything", async () => {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    const data = checkout({
      shipping: { carrier: ShippingCarrier.INPOST_LOCKER, pickupPointId: "NOPE01" },
    });
    await expect(createOrder({ data, cartId, userId: null })).resolves.toEqual({
      ok: false,
      error: "pickup_point_not_found",
    });
    await expect(db.cartItem.count({ where: { cartId } })).resolves.toBe(1);
  });

  it("rejects paused products, quantities over the limit and an empty cart", async () => {
    const paused = await makeCart([{ product: "paused", quantity: 1 }]);
    await expect(
      createOrder({ data: checkout(), cartId: paused.cartId, userId: null }),
    ).resolves.toMatchObject({ error: "sales_paused" });

    const limited = await makeCart([{ product: "limited", quantity: 3 }]);
    await expect(
      createOrder({ data: checkout(), cartId: limited.cartId, userId: null }),
    ).resolves.toMatchObject({ error: "quantity_limit" });

    const empty = await makeCart([]);
    await expect(
      createOrder({ data: checkout(), cartId: empty.cartId, userId: null }),
    ).resolves.toMatchObject({ error: "empty_cart" });
  });

  it("orders nothing when the amount is no longer the one the customer saw", async () => {
    const { cartId } = await makeCart([
      { product: "ready", quantity: 1 },
      { product: "madeToOrder", quantity: 1 },
    ]);
    const shown = { totalGross: 3333 + 5000 + lockerPriceGross, pieces: 2 };
    // The admin hides one of the two products while the checkout is open.
    await db.product.update({ where: { id: products.madeToOrder }, data: { status: "HIDDEN" } });
    try {
      await expect(
        createOrder({ data: checkout({ shown }), cartId, userId: null }),
      ).resolves.toEqual({ ok: false, error: "total_changed" });
      await expect(db.cartItem.count({ where: { cartId } })).resolves.toBe(2);
    } finally {
      await db.product.update({ where: { id: products.madeToOrder }, data: { status: "ACTIVE" } });
    }
    // The same amount for another number of pieces is another basket.
    await expect(
      createOrder({
        data: checkout({ shown: { ...shown, pieces: 3 } }),
        cartId,
        userId: null,
      }),
    ).resolves.toEqual({ ok: false, error: "total_changed" });
    const order = expectCreated(
      await createOrder({ data: checkout({ shown }), cartId, userId: null }),
    );
    expect(order.totalGross).toBe(shown.totalGross);
  });

  it("turns one cart into one order, however fast the button is clicked", async () => {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    const results = await Promise.all([
      createOrder({ data: checkout(), cartId, userId: null }),
      createOrder({ data: checkout(), cartId, userId: null }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toMatchObject({ error: "empty_cart" });
  });
});

describe("discount codes at checkout", () => {
  it("allows a first-order code once per e-mail, whatever its case", async () => {
    const email = nextEmail();
    expectCreated(await placeWithCode(`${codePrefix}FIRST`, email));
    await expect(placeWithCode(`${codePrefix}FIRST`, email.toUpperCase())).resolves.toEqual({
      ok: false,
      error: "discount_rejected",
      discountReason: "first_order_only",
    });
  });

  it("counts a cancelled order as no order at all", async () => {
    const email = nextEmail();
    const first = expectCreated(await placeWithCode(`${codePrefix}FIRST`, email));
    await expireUnpaidOrders(new Date(Date.now() + 4 * 24 * 60 * minute));
    await expect(db.order.findUniqueOrThrow({ where: { id: first.id } })).resolves.toMatchObject({
      status: OrderStatus.CANCELLED,
    });
    expectCreated(await placeWithCode(`${codePrefix}FIRST`, email));
  });

  it("enforces the per-customer limit by e-mail", async () => {
    const email = nextEmail();
    expectCreated(await placeWithCode(`${codePrefix}ONCE`, email));
    await expect(placeWithCode(`${codePrefix}ONCE`, email)).resolves.toMatchObject({
      error: "discount_rejected",
      discountReason: "customer_limit",
    });
    expectCreated(await placeWithCode(`${codePrefix}ONCE`, nextEmail()));
  });

  it("never exceeds the global limit, even for parallel orders", async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () => placeWithCode(`${codePrefix}SINGLE`, nextEmail())),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    // Each loser saw the code either used up in its cart or failed the conditional update.
    for (const result of results.filter((candidate) => !candidate.ok)) {
      expect(result).toMatchObject({ error: "discount_rejected", discountReason: "used_up" });
    }
    await expect(
      db.discountCode.findUniqueOrThrow({ where: { code: `${codePrefix}SINGLE` } }),
    ).resolves.toMatchObject({ usedCount: 1 });
  });
});

describe("startPayment", () => {
  it("waits for a bank transfer without an operator", async () => {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    const order = expectCreated(await createOrder({ data: checkout(), cartId, userId: null }));
    await expect(
      startPayment({ orderId: order.id, accessToken: order.accessToken }),
    ).resolves.toEqual({
      kind: "bank_transfer",
    });
    // A retry does not add a second transfer.
    await startPayment({ orderId: order.id, accessToken: order.accessToken });
    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true },
    });
    expect(stored.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(stored.payments).toMatchObject([
      { provider: "manual", method: PaymentMethod.BANK_TRANSFER, amountGross: order.totalGross },
    ]);
  });

  it("leaves the order NEW after a rejected BLIK code, ready for another try", async () => {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    const order = expectCreated(
      await createOrder({
        data: checkout({ payment: { method: PaymentMethod.BLIK, blikCode: "111111" } }),
        cartId,
        userId: null,
      }),
    );
    await expect(
      startPayment({ orderId: order.id, accessToken: order.accessToken, blikCode: "111111" }),
    ).resolves.toEqual({ kind: "failed", reason: "invalid_blik" });
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      status: OrderStatus.NEW,
    });

    await expect(
      startPayment({
        orderId: order.id,
        accessToken: order.accessToken,
        blikCode: mockBlikSuccessCode,
      }),
    ).resolves.toEqual({ kind: "blik_pending" });
    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true },
    });
    expect(stored.status).toBe(OrderStatus.AWAITING_PAYMENT);
    // The BLIK code is never stored.
    expect(JSON.stringify(stored)).not.toContain(mockBlikSuccessCode);
  });
});

describe("payment webhook", () => {
  it("rejects a bad signature and changes nothing", async () => {
    const { order, externalId } = await startOnlinePayment();
    const response = await paymentWebhookPost(
      webhookRequest(
        {
          kind: "payment",
          eventId: "forged",
          externalId,
          status: "succeeded",
          amountGross: order.totalGross,
          currency: "PLN",
        },
        "not-the-secret",
      ),
      mockParams,
    );
    expect(response.status).toBe(400);
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      status: OrderStatus.AWAITING_PAYMENT,
    });
  });

  it("marks the order paid once, however often the event is delivered", async () => {
    const paid = vi.spyOn(orderNotifications, "orderPaid");
    const { order, externalId } = await startOnlinePayment();
    const event = {
      kind: "payment",
      eventId: `${externalId}:succeeded`,
      externalId,
      status: "succeeded",
      amountGross: order.totalGross,
      currency: "PLN",
    };
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await paymentWebhookPost(webhookRequest(event), mockParams);
      expect(response.status).toBe(200);
    }

    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true, events: true },
    });
    expect(stored.status).toBe(OrderStatus.PAID);
    expect(stored.paidAt).not.toBeNull();
    expect(stored.payments).toMatchObject([{ status: PaymentStatus.SUCCEEDED }]);
    expect(stored.events.filter((entry) => entry.type === "PAID")).toHaveLength(1);
    expect(paid).toHaveBeenCalledTimes(1);
    await expect(
      markOrderPaid({
        payment: { provider: "mock", externalId },
        amountGross: order.totalGross,
        currency: "PLN",
        actorLabel: "test",
      }),
    ).resolves.toBe("already_paid");
  });

  it("asks the operator to retry a notification for a payment not recorded yet", async () => {
    const response = await paymentWebhookPost(
      webhookRequest({
        kind: "payment",
        eventId: "early",
        externalId: "mock_not_recorded",
        status: "succeeded",
        amountGross: 100,
        currency: "PLN",
      }),
      mockParams,
    );
    expect(response.status).toBe(409);
    await expect(
      db.webhookEvent.findUnique({
        where: { provider_externalId: { provider: "mock", externalId: "early" } },
      }),
    ).resolves.toBeNull();
  });

  it("records a failed payment and keeps the order waiting for another try", async () => {
    const { order, externalId } = await startOnlinePayment();
    const response = await paymentWebhookPost(
      webhookRequest({
        kind: "payment",
        eventId: `${externalId}:failed`,
        externalId,
        status: "failed",
        amountGross: order.totalGross,
        currency: "PLN",
      }),
      mockParams,
    );
    expect(response.status).toBe(200);
    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true },
    });
    expect(stored.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(stored.payments).toMatchObject([{ status: PaymentStatus.FAILED }]);
  });

  it("answers 404 for an unknown provider", async () => {
    const response = await paymentWebhookPost(
      new Request("http://localhost/api/webhooks/payments/nope", { method: "POST", body: "{}" }),
      { params: Promise.resolve({ provider: "nope" }) },
    );
    expect(response.status).toBe(404);
  });
});

describe("markOrderPaid", () => {
  it("leaves the order unpaid and alerts the admin when the amount differs", async () => {
    const alert = vi.spyOn(orderNotifications, "adminPaymentProblem");
    const { order, externalId } = await startOnlinePayment();
    await expect(
      markOrderPaid({
        payment: { provider: "mock", externalId },
        amountGross: order.totalGross + 1,
        currency: "PLN",
        actorLabel: "test",
      }),
    ).resolves.toBe("amount_mismatch");
    await expect(
      markOrderPaid({
        payment: { provider: "mock", externalId },
        amountGross: order.totalGross,
        currency: "EUR",
        actorLabel: "test",
      }),
    ).resolves.toBe("amount_mismatch");

    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true, events: true },
    });
    expect(stored.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(stored.payments).toMatchObject([{ status: PaymentStatus.PENDING }]);
    expect(stored.events.filter((entry) => entry.type === "PAYMENT_AMOUNT_MISMATCH")).toHaveLength(
      2,
    );
    expect(alert).toHaveBeenCalledWith(order.id, "amount_mismatch");
  });

  it("revives a cancelled order on a late payment and takes the code use back", async () => {
    const lateAlert = vi.spyOn(orderNotifications, "adminLatePayment");
    const code = `${codePrefix}LATE`;
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }], code);
    const order = expectCreated(await createOrder({ data: checkout(), cartId, userId: null }));
    await startPayment({ orderId: order.id, accessToken: order.accessToken });

    await expireUnpaidOrders(new Date(Date.now() + 4 * 24 * 60 * minute));
    await expect(db.discountCode.findUniqueOrThrow({ where: { code } })).resolves.toMatchObject({
      usedCount: 0,
    });
    // Someone else takes the freed code before the late payment arrives.
    expectCreated(await placeWithCode(code, nextEmail()));

    const payment = await db.payment.findFirstOrThrow({ where: { orderId: order.id } });
    await expect(
      markOrderPaid({
        payment: { paymentId: payment.id },
        amountGross: order.totalGross,
        currency: "PLN",
        actorLabel: "admin:test",
      }),
    ).resolves.toBe("late_payment_restored");

    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { events: true, discountRedemption: true },
    });
    expect(stored.status).toBe(OrderStatus.PAID);
    expect(stored.discountRedemption?.releasedAt).toBeNull();
    expect(stored.events.map((entry) => entry.type)).toContain("LATE_PAYMENT");
    // Restored beyond the limit: the customer paid the discounted price.
    await expect(db.discountCode.findUniqueOrThrow({ where: { code } })).resolves.toMatchObject({
      usedCount: 2,
    });
    expect(lateAlert).toHaveBeenCalledWith(order.id);
  });
});

describe("Przelewy24 payment webhook", () => {
  const p24Env = {
    PAYMENT_PROVIDER: "p24",
    P24_SANDBOX: "true",
    P24_MERCHANT_ID: String(p24FakeConfig.merchantId),
    P24_POS_ID: String(p24FakeConfig.posId),
    P24_CRC: p24FakeConfig.crc,
    P24_API_KEY: p24FakeConfig.apiKey,
  };
  const p24Params = { params: Promise.resolve({ provider: "p24" }) };
  let fake: ReturnType<typeof createP24Fake>;

  beforeEach(() => {
    fake = createP24Fake();
    vi.stubGlobal("fetch", fake.fetchFn);
    for (const [name, value] of Object.entries(p24Env)) vi.stubEnv(name, value);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function notificationRequest(fields: Parameters<typeof signedP24Notification>[0]) {
    const { rawBody, headers } = signedP24Notification(fields);
    return new Request("http://localhost/api/webhooks/payments/p24", {
      method: "POST",
      body: rawBody,
      headers,
    });
  }

  async function startP24Payment() {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    const order = expectCreated(
      await createOrder({
        data: checkout({ payment: { method: PaymentMethod.ONLINE } }),
        cartId,
        userId: null,
      }),
    );
    const next = await startPayment({ orderId: order.id, accessToken: order.accessToken });
    expect(next).toEqual({
      kind: "redirect",
      url: "https://sandbox.przelewy24.pl/trnRequest/RECORDED-SANDBOX-TOKEN",
    });
    const payment = await db.payment.findFirstOrThrow({ where: { orderId: order.id } });
    expect(payment).toMatchObject({ provider: "p24", status: PaymentStatus.PENDING });
    return { order, sessionId: payment.externalId ?? "" };
  }

  it("verifies the transaction with P24 and marks the order paid once", async () => {
    const { order, sessionId } = await startP24Payment();
    const fields = {
      sessionId,
      amount: order.totalGross,
      originAmount: order.totalGross,
      orderId: 300000777,
    };

    const first = await paymentWebhookPost(notificationRequest(fields), p24Params);
    expect(first.status).toBe(200);
    // P24 repeats the notification until it is verified; the repeat changes nothing.
    const repeat = await paymentWebhookPost(notificationRequest(fields), p24Params);
    expect(repeat.status).toBe(200);

    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true, events: true },
    });
    expect(stored.status).toBe(OrderStatus.PAID);
    expect(stored.payments).toMatchObject([{ status: PaymentStatus.SUCCEEDED }]);
    expect(stored.events.filter((entry) => entry.type === "PAID")).toHaveLength(1);
    expect(fake.requests.filter(({ path }) => path === "/api/v1/transaction/verify")).toHaveLength(
      2,
    );
    await expect(
      db.webhookEvent.findUnique({
        where: { provider_externalId: { provider: "p24", externalId: "payment:300000777" } },
      }),
    ).resolves.not.toBeNull();
  });

  it("revives a cancelled order on a late P24 payment and alerts the admin", async () => {
    const lateAlert = vi.spyOn(orderNotifications, "adminLatePayment");
    const { order, sessionId } = await startP24Payment();
    await expireUnpaidOrders(new Date(Date.now() + 31 * minute));
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      status: OrderStatus.CANCELLED,
    });

    const response = await paymentWebhookPost(
      notificationRequest({
        sessionId,
        amount: order.totalGross,
        originAmount: order.totalGross,
        orderId: 300000778,
      }),
      p24Params,
    );
    expect(response.status).toBe(200);

    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { events: true },
    });
    expect(stored.status).toBe(OrderStatus.PAID);
    expect(stored.events.map((entry) => entry.type)).toContain("LATE_PAYMENT");
    expect(lateAlert).toHaveBeenCalledWith(order.id);
  });

  it("answers 400 to a forged notification and 500 when P24 does not confirm it", async () => {
    const { order, sessionId } = await startP24Payment();
    const fields = {
      sessionId,
      amount: order.totalGross,
      originAmount: order.totalGross,
      orderId: 300000779,
    };
    const forged = notificationRequest(fields);
    const body = (await forged.text()).replace(/"sign":"[0-9a-f]+"/, `"sign":"${"0".repeat(96)}"`);
    const forgedResponse = await paymentWebhookPost(
      new Request("http://localhost/api/webhooks/payments/p24", { method: "POST", body }),
      p24Params,
    );
    expect(forgedResponse.status).toBe(400);

    fake.setVerifyAnswer("error");
    await expect(paymentWebhookPost(notificationRequest(fields), p24Params)).rejects.toThrow(
      /Przelewy24 API HTTP 400/,
    );
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      status: OrderStatus.AWAITING_PAYMENT,
    });
  });

  const afterCheckDelay = () => new Date(Date.now() + 4 * minute);
  const lookups = () =>
    fake.requests.filter(({ path }) => path.startsWith("/api/v1/transaction/by/sessionId/"));

  async function paidEvents(orderId: string) {
    return db.orderEvent.count({ where: { orderId, type: "PAID" } });
  }

  it("marks an order paid from reconcile-payments when the notification was lost", async () => {
    const paid = vi.spyOn(orderNotifications, "orderPaid");
    const { order, sessionId } = await startP24Payment();
    const { orderId: p24OrderId } = fake.markPaid(sessionId);

    await expect(reconcileOpenPayments(afterCheckDelay())).resolves.toMatchObject({ paid: 1 });

    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true, events: true },
    });
    expect(stored.status).toBe(OrderStatus.PAID);
    expect(stored.payments).toMatchObject([{ status: PaymentStatus.SUCCEEDED }]);
    expect(stored.events.find((entry) => entry.type === "PAID")?.actor).toBe(
      "cron:reconcile-payments",
    );
    expect(fake.transactions.get(sessionId)?.status).toBe(2);
    expect(paid).toHaveBeenCalledWith(order.id);
    // The notification that finally arrives changes nothing.
    const late = await paymentWebhookPost(
      notificationRequest({
        sessionId,
        amount: order.totalGross,
        originAmount: order.totalGross,
        orderId: p24OrderId,
      }),
      p24Params,
    );
    expect(late.status).toBe(200);
    expect(await paidEvents(order.id)).toBe(1);
  });

  it("leaves an unfinished payment waiting and skips payments younger than 3 minutes", async () => {
    const { order } = await startP24Payment();

    await reconcileOpenPayments(new Date(Date.now() + minute));
    expect(lookups()).toHaveLength(0);

    await reconcileOpenPayments(afterCheckDelay());
    expect(lookups().length).toBeGreaterThan(0);
    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true },
    });
    expect(stored.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(stored.payments).toMatchObject([{ status: PaymentStatus.PENDING }]);
  });

  it("pays an order once when the notification and the cron job arrive together", async () => {
    const paid = vi.spyOn(orderNotifications, "orderPaid");
    const { order, sessionId } = await startP24Payment();
    const { orderId: p24OrderId } = fake.markPaid(sessionId);

    const [webhook] = await Promise.all([
      paymentWebhookPost(
        notificationRequest({
          sessionId,
          amount: order.totalGross,
          originAmount: order.totalGross,
          orderId: p24OrderId,
        }),
        p24Params,
      ),
      reconcileOpenPayments(afterCheckDelay()),
      checkPaymentOnOrderPage(order.id),
    ]);

    expect(webhook.status).toBe(200);
    expect(await paidEvents(order.id)).toBe(1);
    expect(paid).toHaveBeenCalledTimes(1);
    await expect(
      db.payment.findFirstOrThrow({ where: { orderId: order.id } }),
    ).resolves.toMatchObject({ status: PaymentStatus.SUCCEEDED });
    await expect(
      db.orderEvent.count({ where: { orderId: order.id, type: "DUPLICATE_PAYMENT" } }),
    ).resolves.toBe(0);
  });

  it("never cancels an order P24 says is paid when its deadline passes", async () => {
    const cancelled = vi.spyOn(orderNotifications, "orderCancelled");
    const { order, sessionId } = await startP24Payment();
    fake.markPaid(sessionId);

    const result = await expireUnpaidOrders(new Date(Date.now() + 31 * minute));

    expect(result.paidOnCheck).toBeGreaterThanOrEqual(1);
    const stored = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stored.status).toBe(OrderStatus.PAID);
    expect(cancelled).not.toHaveBeenCalledWith(order.id);
  });

  it("keeps an expired order for the next run when P24 cannot be asked", async () => {
    const { order, sessionId } = await startP24Payment();
    fake.markPaid(sessionId);
    fake.setVerifyAnswer("error");

    const result = await expireUnpaidOrders(new Date(Date.now() + 31 * minute));

    expect(result.postponed).toBeGreaterThanOrEqual(1);
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      status: OrderStatus.AWAITING_PAYMENT,
    });
  });

  it("asks P24 from the order page at most once per 15 seconds", async () => {
    const { order, sessionId } = await startP24Payment();
    const now = new Date();

    await checkPaymentOnOrderPage(order.id, now);
    await checkPaymentOnOrderPage(order.id, new Date(now.getTime() + 5_000));
    expect(lookups()).toHaveLength(1);

    fake.markPaid(sessionId);
    await checkPaymentOnOrderPage(order.id, new Date(now.getTime() + 16_000));
    expect(lookups()).toHaveLength(2);
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      status: OrderStatus.PAID,
    });
  });
});

describe("pending order cookie route", () => {
  function pendingRequest(body: unknown, site = "same-origin") {
    return new Request("http://localhost/api/orders/pending", {
      method: "POST",
      headers: { "content-type": "application/json", "sec-fetch-site": site },
      body: JSON.stringify(body),
    });
  }
  const cookieName = "__Host-pending-order";

  it("remembers an online order with the same cookie rules as the cart", async () => {
    const { order } = await startOnlinePayment();
    const response = await pendingOrderPost(pendingRequest({ token: order.accessToken }));

    expect(response.status).toBe(200);
    expect(request.cookies.get(cookieName)).toEqual({
      value: order.accessToken,
      options: { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 86_400 },
    });
  });

  it("refuses a bank transfer, an unknown token and a request from another site", async () => {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    const transfer = expectCreated(await createOrder({ data: checkout(), cartId, userId: null }));
    const { order } = await startOnlinePayment();

    const answers = await Promise.all([
      pendingOrderPost(pendingRequest({ token: transfer.accessToken })),
      pendingOrderPost(pendingRequest({ token: "a".repeat(43) })),
      pendingOrderPost(pendingRequest({ token: order.accessToken }, "cross-site")),
      pendingOrderPost(pendingRequest({ nope: true })),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([404, 404, 403, 400]);
    expect(request.cookies.has(cookieName)).toBe(false);
  });
});

describe("expireUnpaidOrders", () => {
  it("cancels an online payment after 30 minutes, not before", async () => {
    const cancelled = vi.spyOn(orderNotifications, "orderCancelled");
    const { order } = await startOnlinePayment();
    const created = await db.order.findUniqueOrThrow({ where: { id: order.id } });

    await expireUnpaidOrders(new Date(created.createdAt.getTime() + 29 * minute));
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      status: OrderStatus.AWAITING_PAYMENT,
    });

    await expireUnpaidOrders(new Date(created.createdAt.getTime() + 31 * minute));
    const stored = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true, events: true },
    });
    expect(stored.status).toBe(OrderStatus.CANCELLED);
    expect(stored.payments).toMatchObject([{ status: PaymentStatus.FAILED }]);
    expect(stored.events.map((entry) => entry.type)).toContain("PAYMENT_EXPIRED");
    expect(cancelled).toHaveBeenCalledWith(order.id);
  });
});

describe("cron route", () => {
  const cronRequest = (job: string, authorization?: string) =>
    cronPost(
      new Request(`http://localhost/api/cron/${job}`, {
        method: "POST",
        headers: authorization ? { authorization } : {},
      }),
      { params: Promise.resolve({ job }) },
    );

  it("requires the bearer secret", async () => {
    expect((await cronRequest("retention")).status).toBe(401);
    expect((await cronRequest("retention", "Bearer wrong")).status).toBe(401);
  });

  it("answers 404 for an unknown job", async () => {
    expect((await cronRequest("toString", `Bearer ${cronSecret}`)).status).toBe(404);
  });

  it("runs expire-unpaid-orders", async () => {
    const response = await cronRequest("expire-unpaid-orders", `Bearer ${cronSecret}`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ job: "expire-unpaid-orders" });
  });
});

describe("runRetention", () => {
  it("deletes expired carts and clears expired order tokens", async () => {
    const { cartId } = await makeCart([{ product: "ready", quantity: 1 }]);
    await db.cart.update({
      where: { id: cartId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const { cartId: orderCart } = await makeCart([{ product: "ready", quantity: 1 }]);
    const order = expectCreated(
      await createOrder({ data: checkout(), cartId: orderCart, userId: null }),
    );
    await db.order.update({
      where: { id: order.id },
      data: { accessTokenExpiresAt: new Date(Date.now() - 1000) },
    });

    await runRetention();
    await expect(db.cart.findUnique({ where: { id: cartId } })).resolves.toBeNull();
    await expect(db.order.findUniqueOrThrow({ where: { id: order.id } })).resolves.toMatchObject({
      accessTokenEncrypted: null,
    });
    await expect(findOrderIdByAccessToken(order.accessToken)).resolves.toBeNull();
  });
});

describe("placeOrder", () => {
  const useCart = (token: string) =>
    request.cookies.set("__Host-cart", { value: token, options: {} });

  it("places the order and returns the guest's access token", async () => {
    const { token } = await makeCart([{ product: "ready", quantity: 1 }]);
    useCart(token);
    // The browser names the versions of the texts it showed.
    expect(await placeOrder(checkout())).toEqual({ ok: false, error: "invalid_input" });
    const shown = {
      totalGross: 3333 + lockerPriceGross,
      pieces: 1,
      legal: await currentLegalVersions(),
    };
    const result = await placeOrder(checkout({ shown }));
    expect(result).toMatchObject({ ok: true, payment: { kind: "bank_transfer" } });
    if (!result.ok) return;
    await expect(findOrderIdByAccessToken(result.accessToken)).resolves.not.toBeNull();
  });

  it("validates the form on the server", async () => {
    const { token } = await makeCart([{ product: "ready", quantity: 1 }]);
    useCart(token);
    await expect(
      placeOrder({ ...checkout(), consents: { terms: false, privacy: true } }),
    ).resolves.toEqual({ ok: false, error: "invalid_input" });
  });

  it("limits submissions per cart", async () => {
    const { token } = await makeCart([{ product: "ready", quantity: 1 }]);
    useCart(token);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await placeOrder({ invalid: true });
    }
    await expect(placeOrder(checkout())).resolves.toEqual({ ok: false, error: "rate_limited" });
  });

  it("refuses a request without a cart", async () => {
    await expect(placeOrder(checkout())).resolves.toEqual({ ok: false, error: "empty_cart" });
  });
});

describe("findOrderIdByAccessToken", () => {
  it("ignores malformed and unknown tokens", async () => {
    await expect(findOrderIdByAccessToken("short")).resolves.toBeNull();
    await expect(
      findOrderIdByAccessToken(randomBytes(32).toString("base64url")),
    ).resolves.toBeNull();
  });
});

describe("order e-mails", () => {
  async function bankTransferOrder() {
    const { cartId } = await makeCart([{ product: "ready", quantity: 2 }]);
    return expectCreated(await createOrder({ data: checkout(), cartId, userId: null }));
  }

  it("sends the confirmation once, with the transfer details and the order link", async () => {
    const send = vi.spyOn(mailer, "send");
    const order = await bankTransferOrder();

    await expect(orderNotifications.orderPlaced(order.id)).resolves.toBe("sent");
    await expect(orderNotifications.orderPlaced(order.id)).resolves.toBe("skipped");
    expect(send).toHaveBeenCalledTimes(1);

    const [message] = send.mock.calls[0]!;
    const stored = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(message.to).toBe(stored.email);
    expect(message.subject).toBe(`Potwierdzenie zamówienia ${order.number} – 3DP`);
    expect(message.html).toContain(`/zamowienie/${order.accessToken}`);
    expect(message.text).toContain(`zamówienie ${order.number}`);
    expect(message.text).toMatch(/DANE DO PRZELEWU|Dane do przelewu/i);
    await expect(
      db.notification.findUniqueOrThrow({
        where: { dedupeKey: orderNotificationKey(NotificationKind.ORDER_PLACED, order.id) },
      }),
    ).resolves.toMatchObject({ status: NotificationStatus.SENT, attempts: 1 });
  });

  it("keeps a failed e-mail for the retry job, which sends it later", async () => {
    const order = await bankTransferOrder();
    vi.spyOn(mailer, "send").mockRejectedValueOnce(
      Object.assign(new Error("550 rejected: klient@example.com"), {
        code: "EENVELOPE",
        responseCode: 550,
      }),
    );

    await expect(orderNotifications.orderPaid(order.id)).resolves.toBe("failed");
    const failed = await db.notification.findUniqueOrThrow({
      where: { dedupeKey: orderNotificationKey(NotificationKind.ORDER_PAID, order.id) },
    });
    expect(failed).toMatchObject({ status: NotificationStatus.FAILED, attempts: 1 });
    // No address from the SMTP reply is stored.
    expect(failed.lastError).toBe("Error EENVELOPE 550");

    // Too fresh for the job, which leaves e-mails being sent right now alone.
    await retryNotifications(new Date());
    await expect(
      db.notification.findUniqueOrThrow({ where: { id: failed.id } }),
    ).resolves.toMatchObject({ status: NotificationStatus.FAILED, attempts: 1 });

    const result = await retryNotifications(new Date(Date.now() + 5 * minute));
    expect(result.sent).toBeGreaterThanOrEqual(1);
    await expect(
      db.notification.findUniqueOrThrow({ where: { id: failed.id } }),
    ).resolves.toMatchObject({ status: NotificationStatus.SENT, attempts: 2 });
  });

  it("does not send the same e-mail twice when two attempts race", async () => {
    const send = vi.spyOn(mailer, "send");
    const order = await bankTransferOrder();
    // "Anulowane" goes out only while the order is cancelled.
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.CANCELLED } });
    const results = await Promise.all([
      deliverNotification(order.id, NotificationKind.ORDER_CANCELLED),
      deliverNotification(order.id, NotificationKind.ORDER_CANCELLED),
      deliverNotification(order.id, NotificationKind.ORDER_CANCELLED),
    ]);
    expect(results.filter((result) => result === "sent")).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends admin alerts to ADMIN_NOTIFY_EMAIL with the order number only", async () => {
    const send = vi.spyOn(mailer, "send");
    const order = await bankTransferOrder();
    await orderNotifications.adminLatePayment(order.id);
    const [message] = send.mock.calls[0]!;
    const stored = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(message.to).toBe("admin-notify@example.com");
    expect(message.subject).toContain(String(order.number));
    expect(message.html).not.toContain(stored.email);
    expect(message.html).not.toContain(stored.customerName);
  });

  it("renders the shipping e-mail with the tracking number", async () => {
    const send = vi.spyOn(mailer, "send");
    const order = await bankTransferOrder();
    await db.shipment.create({
      data: {
        orderId: order.id,
        carrier: ShippingCarrier.INPOST_LOCKER,
        provider: "mock",
        trackingNumber: "MOCK0000001234",
        trackingUrl: "https://example.com/track/MOCK0000001234",
      },
    });
    try {
      await expect(orderNotifications.orderShipped(order.id)).resolves.toBe("sent");
      const [message] = send.mock.calls[0]!;
      expect(message.text).toContain("MOCK0000001234");
      expect(message.html).toContain("https://example.com/track/MOCK0000001234");
    } finally {
      await db.shipment.deleteMany({ where: { orderId: order.id } });
    }
  });
});

describe("retryPayment", () => {
  it("starts a new online payment by token only", async () => {
    const { order } = await startOnlinePayment();
    await expect(retryPayment({ token: order.accessToken })).resolves.toMatchObject({
      ok: true,
      payment: { kind: "redirect" },
    });
    await expect(db.payment.count({ where: { orderId: order.id } })).resolves.toBe(2);
  });

  it("refuses an unknown token and malformed input", async () => {
    await expect(retryPayment({ token: randomBytes(32).toString("base64url") })).resolves.toEqual({
      ok: false,
      error: "not_found",
    });
    await expect(retryPayment({ token: "x", blikCode: "12" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
  });

  it("limits retries per order, which also limits BLIK guessing", async () => {
    const { order } = await startOnlinePayment();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await retryPayment({ token: order.accessToken });
    }
    await expect(retryPayment({ token: order.accessToken })).resolves.toEqual({
      ok: false,
      error: "rate_limited",
    });
  });
});

describe("getOrderView", () => {
  it("tells the page what to show for each payment state", async () => {
    const { order, externalId } = await startOnlinePayment();
    await expect(getOrderView(order.id)).resolves.toMatchObject({ paymentState: "checking" });

    await markOrderPaid({
      payment: { provider: "mock", externalId },
      amountGross: order.totalGross,
      currency: "PLN",
      actorLabel: "test",
    });
    await expect(getOrderView(order.id)).resolves.toMatchObject({
      paymentState: "paid",
      status: OrderStatus.PAID,
      pickupPoint: { name: "Paczkomat MCK01A", address: "Testowa 1, 00-001 Warszawa" },
    });
  });
});

describe("pickup point search", () => {
  const search = (query: string) =>
    pickupPointsGet(
      new Request(`http://localhost/api/pickup-points?${query}`, {
        headers: { "x-forwarded-for": "203.0.113.30" },
      }),
    );

  it("finds lockers through the shipping provider", async () => {
    const response = await search("carrier=INPOST_LOCKER&q=Gda%C5%84sk");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({ points: [{ id: "MCK05G" }] });
  });

  it("rejects an unknown carrier", async () => {
    expect((await search("carrier=PICKUP&q=x")).status).toBe(400);
  });

  it("checks a point chosen on the map and returns its address", async () => {
    const response = await search("carrier=INPOST_LOCKER&id=MCK03K");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      point: { id: "MCK03K", address: { city: "Kraków" } },
    });
  });

  it("answers 404 for a point the broker does not know, and 400 for a malformed id", async () => {
    const unknown = await search("carrier=INPOST_LOCKER&id=XXX99Z");
    expect(unknown.status).toBe(404);
    await expect(unknown.json()).resolves.toEqual({ point: null });
    expect((await search("carrier=INPOST_LOCKER&id=%3Cscript%3E")).status).toBe(400);
  });
});
