import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  userId: null as string | null,
  headers: new Headers({ "x-forwarded-for": "203.0.113.72" }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
  headers: async () => request.headers,
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () =>
    request.userId
      ? { user: { id: request.userId, email: "x@example.com", role: "CUSTOMER" }, session: {} }
      : null,
}));

import {
  type LegalDocumentKind,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/generated/prisma/enums";
import { listAccountOrders } from "@/lib/account/orders";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { orderNotifications } from "@/lib/notifications/orders";
import { cancelOrderAction, requestOrderLinkAction } from "@/lib/orders/actions";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { getOrderView } from "@/lib/orders/order-view";
import { startPayment } from "@/lib/orders/start-payment";
import * as paymentRegistry from "@/lib/payments/registry";
import type { PaymentProvider, PaymentStatusCheck } from "@/lib/payments/types";
import { createBuyer } from "./helpers/buyer";

const buyer = createBuyer("buyer-orders-test");
const online = { payment: { method: PaymentMethod.ONLINE } } as const;
const hour = 60 * 60 * 1000;
let mails: MailMessage[] = [];

beforeAll(buyer.create);
beforeEach(async () => {
  vi.restoreAllMocks();
  request.userId = null;
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  for (const purpose of ["order-cancel:", "order-link:"]) {
    await db.rateLimit.deleteMany({ where: { key: { startsWith: purpose } } });
  }
});
afterAll(buyer.remove);

const statusOf = async (id: string) =>
  (await db.order.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;

// The operator's answer to "was this paid?".
function operatorSays(getPaymentStatus: PaymentProvider["getPaymentStatus"]) {
  const mock = paymentRegistry.getPaymentProviderById("mock");
  if (!mock) throw new Error("The mock operator is missing");
  vi.spyOn(paymentRegistry, "getPaymentProviderById").mockReturnValue({
    ...mock,
    getPaymentStatus,
  });
}

async function startedOnlineOrder() {
  const order = await buyer.order(online);
  await startPayment({ orderId: order.id, accessToken: order.accessToken });
  const payment = await db.payment.findFirstOrThrow({ where: { orderId: order.id } });
  return { ...order, payment };
}

describe("cancelOrderAction", () => {
  it("cancels a guest's unpaid order once, with an event and an e-mail", async () => {
    const { id, accessToken } = await buyer.order();
    const target = { kind: "guest", token: accessToken };
    await expect(cancelOrderAction(target)).resolves.toEqual({ ok: true });
    await expect(cancelOrderAction(target)).resolves.toEqual({
      ok: false,
      error: "not_cancellable",
    });
    expect(await statusOf(id)).toBe(OrderStatus.CANCELLED);
    const events = await db.orderEvent.findMany({
      where: { orderId: id, type: "STATUS_CANCELLED" },
    });
    expect(events.map(({ actor }) => actor)).toEqual(["guest"]);
    expect(mails.filter(({ subject }) => subject.includes("anulowane"))).toHaveLength(1);
    await expect(
      db.payment.count({ where: { orderId: id, status: PaymentStatus.PENDING } }),
    ).resolves.toBe(0);
  });

  it("refuses a guest without the right token", async () => {
    const { id, number } = await buyer.order();
    for (const target of [
      { kind: "guest", token: "x".repeat(43) },
      { kind: "guest", token: 7 },
      { kind: "guest", token: "x".repeat(500) },
    ]) {
      await expect(cancelOrderAction(target)).resolves.toEqual({ ok: false, error: "not_found" });
    }
    // The order number is not a key without a session.
    await expect(cancelOrderAction({ kind: "account", orderNumber: number })).resolves.toEqual({
      ok: false,
      error: "unauthorized",
    });
    await expect(cancelOrderAction(null)).resolves.toMatchObject({ ok: false });
    expect(await statusOf(id)).toBe(OrderStatus.NEW);
  });

  it("lets a customer cancel only an own order", async () => {
    const [owner, stranger] = [await buyer.customer(), await buyer.customer()];
    const { id, number } = await buyer.order({}, { userId: owner });
    const target = { kind: "account", orderNumber: number };
    request.userId = stranger;
    await expect(cancelOrderAction(target)).resolves.toEqual({ ok: false, error: "not_found" });
    request.userId = owner;
    await expect(cancelOrderAction(target)).resolves.toEqual({ ok: true });
    const event = await db.orderEvent.findFirstOrThrow({
      where: { orderId: id, type: "STATUS_CANCELLED" },
    });
    expect(event.actor).toBe(`customer:${owner}`);
    // No admin acted, so the admin's log stays empty.
    await expect(db.auditLog.count({ where: { entityId: id } })).resolves.toBe(0);
  });

  it("never cancels a paid order", async () => {
    const { id, accessToken } = await buyer.order();
    await db.order.update({ where: { id }, data: { status: OrderStatus.PAID } });
    await expect(cancelOrderAction({ kind: "guest", token: accessToken })).resolves.toEqual({
      ok: false,
      error: "not_cancellable",
    });
  });

  it("keeps the order when the operator already has the money", async () => {
    const { id, accessToken, payment, totalGross } = await startedOnlineOrder();
    const paid: PaymentStatusCheck = {
      kind: "paid",
      eventId: `buyer-orders-${payment.id}`,
      amountGross: totalGross,
      currency: "PLN",
    };
    operatorSays(async () => paid);
    await expect(cancelOrderAction({ kind: "guest", token: accessToken })).resolves.toEqual({
      ok: false,
      error: "paid_meanwhile",
    });
    expect(await statusOf(id)).toBe(OrderStatus.PAID);
  });

  it("keeps the order when the operator does not answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { id, accessToken } = await startedOnlineOrder();
    operatorSays(async () => {
      throw new Error("timeout");
    });
    await expect(cancelOrderAction({ kind: "guest", token: accessToken })).resolves.toEqual({
      ok: false,
      error: "payment_check_failed",
    });
    expect(await statusOf(id)).toBe(OrderStatus.AWAITING_PAYMENT);
  });

  it("is revived by a payment that comes after the cancellation", async () => {
    const { id, accessToken, payment, totalGross } = await startedOnlineOrder();
    operatorSays(async () => ({ kind: "not_paid" }));
    await expect(cancelOrderAction({ kind: "guest", token: accessToken })).resolves.toEqual({
      ok: true,
    });
    await expect(
      markOrderPaid({
        payment: { provider: payment.provider, externalId: payment.externalId ?? "" },
        amountGross: totalGross,
        currency: "PLN",
        actorLabel: "webhook:mock",
      }),
    ).resolves.toBe("late_payment_restored");
    expect(await statusOf(id)).toBe(OrderStatus.PAID);
  });

  it("stops after too many attempts", async () => {
    const target = { kind: "guest", token: "y".repeat(43) };
    for (let attempt = 0; attempt < 10; attempt++) await cancelOrderAction(target);
    await expect(cancelOrderAction(target)).resolves.toEqual({ ok: false, error: "rate_limited" });
  });
});

const linkTo = (body: string) => /\/zamowienie\/([\w-]{43})/.exec(body)?.[1];

describe("requestOrderLinkAction", () => {
  const emailOf = async (id: string) =>
    (await db.order.findUniqueOrThrow({ where: { id }, select: { email: true } })).email;

  it("sends the link that already works, only to the address on the order", async () => {
    const { id, number, accessToken } = await buyer.order();
    const email = await emailOf(id);
    const input = { orderNumber: `#${number}`, email: email.toUpperCase(), purpose: "order" };
    await expect(requestOrderLinkAction(input)).resolves.toEqual({ ok: true });
    expect(mails.map(({ to }) => to)).toEqual([email]);
    expect(linkTo(mails[0]?.html ?? "")).toBe(accessToken);
    await expect(findOrderIdByAccessToken(accessToken)).resolves.toBe(id);
  });

  it("answers the same and sends nothing when the number and the address do not match", async () => {
    const [one, other] = [await buyer.order(), await buyer.order()];
    for (const input of [
      { orderNumber: String(one.number), email: await emailOf(other.id), purpose: "order" },
      { orderNumber: "999999999", email: await emailOf(one.id), purpose: "withdrawal" },
    ]) {
      await expect(requestOrderLinkAction(input)).resolves.toEqual({ ok: true });
    }
    expect(mails).toHaveLength(0);
  });

  it("answers the same when the mail server fails, and logs no personal data", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { id, number } = await buyer.order();
    const email = await emailOf(id);
    vi.spyOn(mailer, "send").mockRejectedValue(new Error(`refused ${email}`));
    await expect(
      requestOrderLinkAction({ orderNumber: String(number), email, purpose: "order" }),
    ).resolves.toEqual({ ok: true });
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain(email);
  });

  it("replaces an expired link with a new one that leads to the withdrawal", async () => {
    const { id, number, accessToken } = await buyer.order();
    await db.order.update({
      where: { id },
      // What the retention job leaves behind.
      data: { accessTokenExpiresAt: new Date(Date.now() - 1000), accessTokenEncrypted: null },
    });
    await requestOrderLinkAction({
      orderNumber: String(number),
      email: await emailOf(id),
      purpose: "withdrawal",
    });
    const token = linkTo(mails[0]?.html ?? "") ?? "";
    expect(token).not.toBe(accessToken);
    expect(mails[0]?.html).toContain(`/zamowienie/${token}/odstapienie`);
    await expect(findOrderIdByAccessToken(token)).resolves.toBe(id);
    await expect(findOrderIdByAccessToken(accessToken)).resolves.toBeNull();
  });

  it("sends one and the same new link to two requests at once", async () => {
    const { id, number } = await buyer.order();
    await db.order.update({
      where: { id },
      data: { accessTokenExpiresAt: new Date(Date.now() - 1000) },
    });
    const input = { orderNumber: String(number), email: await emailOf(id), purpose: "order" };
    await Promise.all([requestOrderLinkAction(input), requestOrderLinkAction(input)]);
    expect(mails).toHaveLength(2);
    const [first, second] = mails.map(({ html }) => linkTo(html ?? ""));
    expect(first).toBe(second);
    await expect(findOrderIdByAccessToken(first ?? "")).resolves.toBe(id);
  });

  it("never replaces a working link it cannot read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { id, number, accessToken } = await buyer.order();
    await db.order.update({ where: { id }, data: { accessTokenEncrypted: "v1.broken" } });
    await requestOrderLinkAction({
      orderNumber: String(number),
      email: await emailOf(id),
      purpose: "order",
    });
    expect(mails).toHaveLength(0);
    await expect(findOrderIdByAccessToken(accessToken)).resolves.toBe(id);
  });

  it("limits one order and one address on the internet, and refuses a broken form", async () => {
    const { id, number } = await buyer.order();
    const input = { orderNumber: String(number), email: await emailOf(id), purpose: "order" };
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(requestOrderLinkAction(input)).resolves.toEqual({ ok: true });
    }
    await expect(requestOrderLinkAction(input)).resolves.toEqual({
      ok: false,
      error: "rate_limited",
    });
    expect(mails).toHaveLength(5);

    for (let attempt = 0; attempt < 4; attempt++) {
      await requestOrderLinkAction({ ...input, orderNumber: String(900_000_000 + attempt) });
    }
    await expect(requestOrderLinkAction({ ...input, orderNumber: "900000009" })).resolves.toEqual({
      ok: false,
      error: "rate_limited",
    });
    for (const broken of [null, {}, { ...input, email: "x" }, { ...input, orderNumber: "abc" }]) {
      await expect(requestOrderLinkAction(broken)).resolves.toEqual({
        ok: false,
        error: "invalid_input",
      });
    }
    const keys = await db.rateLimit.findMany({ where: { key: { startsWith: "order-link:" } } });
    expect(JSON.stringify(keys)).not.toContain("example.com");
  });
});

describe("the order confirmation", () => {
  const publishedBy = "buyer-orders-test";
  const removeDocuments = () => db.legalDocumentVersion.deleteMany({ where: { publishedBy } });
  const publish = (kind: LegalDocumentKind, version: string, text: string, publishedAt: Date) =>
    db.legalDocumentVersion.create({
      data: {
        kind,
        version,
        publishedAt,
        publishedBy,
        content: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        },
      },
    });
  beforeEach(removeDocuments);
  afterAll(removeDocuments);

  // Far ahead, so documents of other suites are never the newest.
  const inYear = (year: number) => new Date(Date.UTC(year, 0, 15));

  it("carries the terms that were accepted, not the newest ones", async () => {
    await publish("TERMS", "2090-01-15", "Regulamin zaakceptowany", inYear(2090));
    await publish("RETURNS", "2090-01-15", "Pouczenie z dnia zakupu", inYear(2090));
    const { id } = await buyer.order();
    await db.order.update({ where: { id }, data: { createdAt: inYear(2091) } });
    await publish("TERMS", "2092-01-15", "Regulamin nowszy", inYear(2092));
    await publish("RETURNS", "2092-01-15", "Pouczenie nowsze", inYear(2092));

    await expect(orderNotifications.orderPlaced(id)).resolves.toBe("sent");
    const html = mails[0]?.html ?? "";
    expect(html).toContain("Regulamin zaakceptowany");
    expect(html).toContain("Pouczenie z dnia zakupu");
    expect(html).not.toMatch(/Regulamin nowszy|Pouczenie nowsze/);
  });

  it("goes out without a document that is missing, and logs only the order id", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { id } = await buyer.order();
    await db.order.update({ where: { id }, data: { termsVersion: "gone" } });
    await expect(orderNotifications.orderPlaced(id)).resolves.toBe("sent");
    expect(mails[0]?.html).not.toMatch(/\[[A-Z]|TODO/);
    expect(log.mock.calls.flat().join(" ")).toContain(id);
    expect(log.mock.calls.flat().join(" ")).not.toContain("example.com");
  });
});

describe("the order as the customer sees it", () => {
  it("thanks only right after ordering, and shows the parcel once it is sent", async () => {
    const { id } = await buyer.order();
    await expect(getOrderView(id)).resolves.toMatchObject({
      justPlaced: true,
      canCancel: true,
      tracking: null,
    });
    await expect(getOrderView(id, new Date(Date.now() + 2 * hour))).resolves.toMatchObject({
      justPlaced: false,
    });

    await db.order.update({ where: { id }, data: { status: OrderStatus.SHIPPED } });
    await db.shipment.create({
      data: {
        orderId: id,
        provider: "manual",
        carrier: "DPD",
        trackingNumber: "PL123",
        trackingUrl: "https://tracking.example.com/PL123",
      },
    });
    const view = await getOrderView(id);
    expect(view).toMatchObject({
      justPlaced: false,
      canCancel: false,
      tracking: { number: "PL123", url: "https://tracking.example.com/PL123" },
    });
    expect(view.progress).toMatchObject({ kind: "steps" });
  });

  it("offers cancelling in the account only for unpaid orders", async () => {
    const userId = await buyer.customer();
    const unpaid = await buyer.order({}, { userId });
    const paid = await buyer.order({}, { userId });
    await db.order.update({ where: { id: paid.id }, data: { status: OrderStatus.PAID } });
    const { orders } = await listAccountOrders(userId, 1);
    expect(Object.fromEntries(orders.map((order) => [order.number, order.canCancel]))).toEqual({
      [unpaid.number]: true,
      [paid.number]: false,
    });
  });
});
