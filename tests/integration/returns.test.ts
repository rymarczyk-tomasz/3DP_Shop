import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  userId: null as string | null,
  headers: new Headers({ "x-forwarded-for": "203.0.113.60" }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
  headers: async () => request.headers,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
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
  NotificationKind,
  NotificationStatus,
  OrderStatus,
  PaymentMethod,
  ProductAvailability,
  ProductStatus,
  ReturnType,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import { getAdminReturn } from "@/lib/admin/returns";
import { formatDateTimePL } from "@/lib/dates";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { deliverReturnNotifications, orderNotifications } from "@/lib/notifications/orders";
import { retryNotifications } from "@/lib/notifications/retry";
import { createOrder } from "@/lib/orders/create-order";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { createAccountReturnAction, createGuestReturnAction } from "@/lib/returns/actions";
import { createReturnRequest } from "@/lib/returns/create-return";
import { checkoutSchema } from "@/lib/validation/checkout";

const prefix = "returns-test";
const emailDomain = "returns-test.example.com";
const users = { a: "", b: "" };
let productId = "";
const day = 24 * 60 * 60 * 1000;

async function removeFixtures() {
  const orders = await db.order.findMany({
    where: { email: { endsWith: emailDomain } },
    select: { id: true },
  });
  const orderIds = orders.map((order) => order.id);
  await db.notification.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.returnRequest.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.consent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.payment.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.order.deleteMany({ where: { id: { in: orderIds } } });
  await db.cart.deleteMany({
    where: { items: { some: { product: { slug: { startsWith: prefix } } } } },
  });
  await db.user.deleteMany({ where: { email: { endsWith: emailDomain } } });
  await db.priceHistory.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "returns:" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "checkout:" } } });
}

// A paid order of 2 pieces; delivered `deliveredDaysAgo` days ago when given.
async function paidOrder(
  userId: string | null,
  {
    deliveredDaysAgo,
    status = OrderStatus.PAID,
  }: { deliveredDaysAgo?: number; status?: OrderStatus } = {},
) {
  const cart = await db.cart.create({
    data: {
      expiresAt: new Date(Date.now() + day),
      items: { create: [{ productId, quantity: 2 }] },
    },
  });
  const result = await createOrder({
    data: checkoutSchema.parse({
      contact: {
        name: "Jan Testowy",
        email: `buyer.${randomUUID()}@${emailDomain}`,
        phone: "600100200",
      },
      shipping: { carrier: ShippingCarrier.INPOST_LOCKER, pickupPointId: "MCK01A" },
      payment: { method: PaymentMethod.BANK_TRANSFER },
      invoice: { wantsInvoice: false },
      consents: { terms: true, privacy: true },
    }),
    cartId: cart.id,
    userId,
  });
  if (!result.ok) throw new Error(result.error);
  const delivered = deliveredDaysAgo !== undefined;
  await db.order.update({
    where: { id: result.order.id },
    data: { status: delivered ? OrderStatus.DELIVERED : status, paidAt: new Date() },
  });
  if (delivered) {
    await db.orderEvent.create({
      data: {
        orderId: result.order.id,
        type: "STATUS_DELIVERED",
        createdAt: new Date(Date.now() - deliveredDaysAgo * day),
      },
    });
  }
  const item = await db.orderItem.findFirstOrThrow({ where: { orderId: result.order.id } });
  return { ...result.order, itemId: item.id };
}

const withdrawal = (orderItemId: string, quantity: number) => ({
  type: ReturnType.WITHDRAWAL,
  items: [{ orderItemId, quantity }],
  reason: "",
});

beforeAll(async () => {
  await removeFixtures();
  for (const [carrier, name, priceGross] of [
    [ShippingCarrier.INPOST_LOCKER, "InPost Paczkomat", 1599],
  ] as const) {
    await db.shippingMethod.upsert({
      where: { carrier },
      update: {},
      create: { carrier, name, priceGross },
    });
  }
  for (const key of ["a", "b"] as const) {
    const id = randomUUID();
    await db.user.create({
      data: { id, name: `User ${key}`, email: `${key}.${id}@${emailDomain}`, emailVerified: true },
    });
    users[key] = id;
  }
  const category = await db.category.create({ data: { slug: prefix, name: "Returns test" } });
  const product = await db.product.create({
    data: {
      slug: `${prefix}-ready`,
      sku: "RETURNS-TEST",
      name: "Returns test uchwyt",
      description: "Returns test",
      priceGross: 3000,
      status: ProductStatus.ACTIVE,
      availability: ProductAvailability.READY,
      categoryId: category.id,
    },
  });
  await rebuildPriceTimeline(product.id, new Date(Date.now() - 2 * day));
  productId = product.id;
});

beforeEach(async () => {
  request.userId = null;
  vi.restoreAllMocks();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "returns:" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "checkout:" } } });
});

afterAll(removeFixtures);

describe("return requests", () => {
  it("confirm every request of one order by e-mail, once each", async () => {
    const order = await paidOrder(null);
    // The checkout sends this one; here it would only wait for the retry job below.
    await orderNotifications.adminNewOrder(order.id);
    const send = vi.spyOn(mailer, "send");

    expect(
      await createGuestReturnAction(order.accessToken, withdrawal(order.itemId, 1)),
    ).toMatchObject({
      ok: true,
    });
    expect(
      await createGuestReturnAction(order.accessToken, withdrawal(order.itemId, 1)),
    ).toMatchObject({
      ok: true,
    });

    const stored = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    const toCustomer = send.mock.calls.filter(([message]) => message.to === stored.email);
    const toAdmin = send.mock.calls.filter(
      ([message]) => message.to === "admin-notify@example.com",
    );
    expect(toCustomer).toHaveLength(2);
    expect(toAdmin).toHaveLength(2);
    expect(toCustomer[0]?.[0].text).toContain("Returns test uchwyt");
    expect(toCustomer[0]?.[0].text).toContain("Znajdź zamówienie");
    // The admin copy carries no personal data.
    expect(toAdmin[0]?.[0].text).not.toContain(stored.email);

    // Sending again, or the retry job, sends nothing more.
    const requests = await db.returnRequest.findMany({ where: { orderId: order.id } });
    for (const { id } of requests) await deliverReturnNotifications(id);
    await retryNotifications(new Date(Date.now() + day));
    // The job also sends what other tests left in the queue, so only this order counts.
    const aboutOrder = send.mock.calls.filter(([message]) =>
      message.subject.includes(String(stored.number)),
    );
    expect(aboutOrder).toHaveLength(4);
    const rows = await db.notification.findMany({
      where: {
        orderId: order.id,
        kind: { in: [NotificationKind.RETURN_RECEIVED, NotificationKind.ADMIN_RETURN_RECEIVED] },
      },
    });
    expect(rows).toHaveLength(4);
    expect(rows.every((row) => row.status === NotificationStatus.SENT)).toBe(true);
  });

  it("keep the confirmation queued when sending fails, for the retry job", async () => {
    const order = await paidOrder(null);
    vi.spyOn(mailer, "send").mockRejectedValue(new Error("SMTP down"));
    expect(
      await createGuestReturnAction(order.accessToken, withdrawal(order.itemId, 1)),
    ).toMatchObject({
      ok: true,
    });
    const send = vi.spyOn(mailer, "send").mockResolvedValue();
    await retryNotifications(new Date(Date.now() + day));
    expect(send.mock.calls.map(([message]) => message.subject).join()).toContain(
      "Potwierdzenie zgłoszenia",
    );
  });

  it("never report more pieces than ordered, even at once", async () => {
    const order = await paidOrder(null);
    const results = await Promise.all([
      createReturnRequest(order.id, {
        type: ReturnType.WITHDRAWAL,
        items: [{ orderItemId: order.itemId, quantity: 2 }],
        reason: null,
      }),
      createReturnRequest(order.id, {
        type: ReturnType.WITHDRAWAL,
        items: [{ orderItemId: order.itemId, quantity: 2 }],
        reason: null,
      }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({ ok: false, error: "too_many" });
    // A complaint is a separate matter.
    expect(
      await createReturnRequest(order.id, {
        type: ReturnType.COMPLAINT,
        items: [{ orderItemId: order.itemId, quantity: 1 }],
        reason: "Pękł magnes po tygodniu.",
      }),
    ).toMatchObject({ ok: true });
  });

  it("record a late withdrawal for the owner to decide, but nothing for an unpaid order", async () => {
    const late = await paidOrder(null, { deliveredDaysAgo: 20 });
    const result = await createGuestReturnAction(late.accessToken, withdrawal(late.itemId, 1));
    if (!result.ok) throw new Error(result.error);
    const inPanel = await getAdminReturn(result.number);
    expect(inPanel?.lateAfter).toBeInstanceOf(Date);
    expect(inPanel?.status).toBe("NEW");

    const ancient = await paidOrder(null, { deliveredDaysAgo: 3 * 365 });
    expect(
      await createGuestReturnAction(ancient.accessToken, withdrawal(ancient.itemId, 1)),
    ).toEqual({ ok: false, error: "window_closed" });
    expect(
      await createGuestReturnAction(late.accessToken, {
        type: ReturnType.COMPLAINT,
        items: [{ orderItemId: late.itemId, quantity: 1 }],
        reason: "Pękł magnes po tygodniu.",
      }),
    ).toMatchObject({ ok: true });

    const unpaid = await paidOrder(null, { status: OrderStatus.AWAITING_PAYMENT });
    expect(await createGuestReturnAction(unpaid.accessToken, withdrawal(unpaid.itemId, 1))).toEqual(
      {
        ok: false,
        error: "window_closed",
      },
    );
  });

  it("are recorded once however often the same form is sent", async () => {
    const send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
    const order = await paidOrder(null);
    const input = { ...withdrawal(order.itemId, 1), requestKey: randomUUID() };
    const submit = () => createGuestReturnAction(order.accessToken, input);
    const [first, second] = await Promise.all([submit(), submit()]);
    const third = await submit();
    expect(first).toMatchObject({ ok: true });
    expect(second).toEqual(first);
    expect(third).toEqual(first);
    await expect(db.returnRequest.count({ where: { orderId: order.id } })).resolves.toBe(1);
    const toCustomer = send.mock.calls.filter(([{ to }]) => to.endsWith(emailDomain));
    expect(toCustomer).toHaveLength(1);

    // Changed after the answer got lost: the first statement stands, nothing is added.
    await expect(
      createGuestReturnAction(order.accessToken, { ...input, reason: "Jednak inny powód" }),
    ).resolves.toEqual({ ok: false, error: "already_recorded" });
    await expect(db.returnRequest.count({ where: { orderId: order.id } })).resolves.toBe(1);

    // Another form of the same order is another request, for what is left.
    const next = await createGuestReturnAction(order.accessToken, {
      ...input,
      requestKey: randomUUID(),
    });
    expect(next).toMatchObject({ ok: true });
    expect(next).not.toEqual(first);
  });

  it("confirm a withdrawal with its content, date and time", async () => {
    const send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
    const order = await paidOrder(null);
    await createGuestReturnAction(order.accessToken, withdrawal(order.itemId, 2));
    const message = send.mock.calls
      .map(([mail]) => mail)
      .find(({ to }) => to.endsWith(emailDomain));
    const { createdAt } = await db.returnRequest.findFirstOrThrow({ where: { orderId: order.id } });
    expect(message?.html).toContain("Odstępuję od umowy sprzedaży");
    expect(message?.html).toContain("Jan Testowy");
    expect(message?.html).toContain("Returns test uchwyt");
    expect(message?.html).toContain(formatDateTimePL(createdAt));
  });

  it("accept a guest only with a valid, unexpired order token, within a limit", async () => {
    const order = await paidOrder(null);
    expect(await createGuestReturnAction("x".repeat(43), withdrawal(order.itemId, 1))).toEqual({
      ok: false,
      error: "not_found",
    });
    await db.order.update({
      where: { id: order.id },
      data: { accessTokenExpiresAt: new Date(Date.now() - 1000) },
    });
    expect(await createGuestReturnAction(order.accessToken, withdrawal(order.itemId, 1))).toEqual({
      ok: false,
      error: "not_found",
    });
    await db.order.update({
      where: { id: order.id },
      data: { accessTokenExpiresAt: new Date(Date.now() + day) },
    });

    // With the expired attempt above, these use up the 5 attempts a token gets per day.
    for (let attempt = 0; attempt < 4; attempt++) {
      await createGuestReturnAction(order.accessToken, {
        type: "WITHDRAWAL",
        items: [],
        reason: "",
      });
    }
    expect(await createGuestReturnAction(order.accessToken, withdrawal(order.itemId, 1))).toEqual({
      ok: false,
      error: "rate_limited",
    });
    expect(await db.returnRequest.count({ where: { orderId: order.id } })).toBe(0);
  });

  it("let a signed-in customer report only their own orders (IDOR)", async () => {
    const own = await paidOrder(users.a);
    request.userId = users.b;
    expect(await createAccountReturnAction(own.number, withdrawal(own.itemId, 1))).toEqual({
      ok: false,
      error: "not_found",
    });
    request.userId = null;
    expect(await createAccountReturnAction(own.number, withdrawal(own.itemId, 1))).toEqual({
      ok: false,
      error: "unauthorized",
    });
    request.userId = users.a;
    expect(await createAccountReturnAction(own.number, withdrawal(own.itemId, 1))).toMatchObject({
      ok: true,
    });
    // An order item of another order cannot be smuggled in.
    const other = await paidOrder(users.b);
    expect(await createAccountReturnAction(own.number, withdrawal(other.itemId, 1))).toEqual({
      ok: false,
      error: "unknown_item",
    });
  });
});
