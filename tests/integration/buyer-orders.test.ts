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

import { OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import { listAccountOrders } from "@/lib/account/orders";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { cancelOrderAction } from "@/lib/orders/actions";
import { markOrderPaid } from "@/lib/orders/mark-paid";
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
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "order-cancel:" } } });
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
