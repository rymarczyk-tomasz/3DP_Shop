import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NotificationKind,
  OrderStatus,
  PaymentMethod,
  ShipmentStatus,
} from "@/generated/prisma/enums";
import { getDashboard } from "@/lib/admin/dashboard";
import { getAdminOrder } from "@/lib/admin/order-details";
import { searchAdminOrders } from "@/lib/admin/orders";
import { syncShipments } from "@/lib/cron/sync-shipments";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { formatPLN } from "@/lib/money";
import { orderNotifications } from "@/lib/notifications/orders";
import { retryNotifications } from "@/lib/notifications/retry";
import { confirmBankTransfer } from "@/lib/orders/confirm-transfer";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import { startPayment } from "@/lib/orders/start-payment";
import { newOrderEmailsKey } from "@/lib/settings/shop-details";
import { getShippingProviderById } from "@/lib/shipping/registry";
import { applyShipmentStatus } from "@/lib/shipping/shipment-status";
import { shipOrder } from "@/lib/shipping/ship-order";
import { createBuyer } from "./helpers/buyer";

const buyer = createBuyer("owner-notices-test");
const owner = "admin-notify@example.com";
const day = 24 * 60 * 60 * 1000;
const change = { actorLabel: "admin:tester", audit: { actorId: "tester", ip: null } };
let mails: MailMessage[] = [];

const toOwner = () => mails.filter(({ to }) => to === owner);
// The retry job also sends what other tests left in the queue.
const toOwnerAbout = (number: number) =>
  toOwner().filter(({ subject }) => subject.includes(String(number)));
const queued = (orderId: string, kind: NotificationKind) =>
  db.notification.count({ where: { orderId, kind } });

beforeAll(buyer.create);
beforeEach(async () => {
  vi.restoreAllMocks();
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  await db.storeSetting.deleteMany({ where: { key: newOrderEmailsKey } });
});
afterAll(async () => {
  await db.storeSetting.deleteMany({ where: { key: newOrderEmailsKey } });
  const orders = await db.order.findMany({
    where: { email: { endsWith: `@${buyer.domain}` } },
    select: { id: true },
  });
  await db.auditLog.deleteMany({ where: { entityId: { in: orders.map(({ id }) => id) } } });
  await buyer.remove();
});

async function payOnline() {
  const order = await buyer.order({ payment: { method: PaymentMethod.ONLINE } });
  await startPayment({ orderId: order.id, accessToken: order.accessToken });
  const payment = await db.payment.findFirstOrThrow({ where: { orderId: order.id } });
  const pay = () =>
    markOrderPaid({
      payment: { paymentId: payment.id },
      amountGross: payment.amountGross,
      currency: "PLN",
      actorLabel: "webhook:mock",
    });
  return { order, pay };
}

describe("the e-mail about a new order", () => {
  it("comes once when an online order is paid, whatever the operator repeats", async () => {
    const { order, pay } = await payOnline();
    await orderNotifications.adminNewOrder(order.id);
    expect(toOwner()).toHaveLength(0);
    await Promise.all([pay(), pay(), pay()]);
    await pay();
    expect(toOwner()).toHaveLength(1);
    const [mail] = toOwner();
    expect(mail?.subject).toBe(`[3DP] Nowe zamówienie ${order.number}`);
    expect(mail?.text).toContain(formatPLN(order.totalGross));
    expect(mail?.html).toContain(`/admin/zamowienia/${order.number}`);
    // Nobody and nothing else: who ordered is in the panel.
    expect(`${mail?.html}${mail?.text}`).not.toMatch(/Testowy|600100200|owner-notices|Uchwyt/);
  });

  it("comes when a transfer order is placed, and not again with the money", async () => {
    const order = await buyer.order();
    await startPayment({ orderId: order.id, accessToken: order.accessToken });
    await orderNotifications.adminNewOrder(order.id);
    expect(toOwner()).toHaveLength(1);
    expect(toOwner()[0]?.text).toContain("czeka na przelew");
    expect(await confirmBankTransfer(order.id, change)).toBe("paid");
    expect(toOwner()).toHaveLength(1);
  });

  it("says what is true when it leaves late, and nothing about a cancelled order", async () => {
    const [paid, cancelled] = [await buyer.order(), await buyer.order()];
    await startPayment({ orderId: paid.id, accessToken: paid.accessToken });
    expect(await confirmBankTransfer(paid.id, change)).toBe("paid");
    await db.order.update({
      where: { id: cancelled.id },
      data: { status: OrderStatus.CANCELLED },
    });
    await orderNotifications.adminNewOrder(paid.id);
    await orderNotifications.adminNewOrder(cancelled.id);
    expect(toOwner()).toHaveLength(1);
    expect(toOwner()[0]?.text).toContain("jest opłacone");
  });

  it("does not come when the owner switched it off", async () => {
    await db.storeSetting.create({ data: { key: newOrderEmailsKey, value: false } });
    const { order, pay } = await payOnline();
    await pay();
    const transfer = await buyer.order();
    await orderNotifications.adminNewOrder(transfer.id);
    expect(toOwner()).toHaveLength(0);
    expect(await queued(order.id, NotificationKind.ADMIN_NEW_ORDER)).toBe(0);
    // The customer still gets the confirmation.
    expect(mails).toHaveLength(1);
  });
});

describe("a parcel to look at", () => {
  async function sent() {
    const order = await buyer.order();
    await orderNotifications.adminNewOrder(order.id);
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.PAID } });
    await shipOrder(order.id);
    const shipment = await db.shipment.findUniqueOrThrow({ where: { orderId: order.id } });
    mails = [];
    return { ...order, shipmentId: shipment.id };
  }
  const update = (order: { id: string; shipmentId: string }, status: ShipmentStatus) =>
    db.$transaction((tx) =>
      applyShipmentStatus(tx, {
        shipmentId: order.shipmentId,
        orderId: order.id,
        status,
        actorLabel: "test",
      }),
    );
  const deliver = () => retryNotifications(new Date(Date.now() + 10 * 60 * 1000));
  const problemOf = async (number: number) =>
    (await searchAdminOrders(String(number))).rows.find((row) => row.number === number)
      ?.parcelProblem;

  it("that comes back is mailed once and marked in the list and on the dashboard", async () => {
    const order = await sent();
    expect(await problemOf(order.number)).toBeNull();
    await update(order, ShipmentStatus.RETURNED);
    await update(order, ShipmentStatus.RETURNED);
    await deliver();
    await deliver();
    expect(toOwnerAbout(order.number).map(({ subject }) => subject)).toEqual([
      `[3DP] Paczka wraca: zamówienie ${order.number}`,
    ]);
    expect(toOwnerAbout(order.number)[0]?.text).not.toMatch(/Testowy|600100200/);
    expect(await problemOf(order.number)).toBe("returned");
    expect((await getAdminOrder(order.number))?.shipment?.problem).toBe("returned");
    const { parcels } = await getDashboard();
    expect(parcels.total).toBeGreaterThan(0);
    // The money went back, so nothing is left to do.
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.REFUNDED } });
    expect(await problemOf(order.number)).toBeNull();
  });

  it("that stands still is mailed once, and moves out of the list with the next news", async () => {
    const order = await sent();
    const provider = getShippingProviderById("mock");
    if (!provider) throw new Error("Expected the mock broker");
    const tracking = vi.fn(async () => ({
      status: ShipmentStatus.CREATED,
      trackingNumber: null,
      trackingUrl: null,
    }));
    const sync = (at = new Date()) =>
      syncShipments(at, {
        providerFor: () => ({ ...provider, getTracking: tracking }),
      });
    await sync();
    expect(await queued(order.id, NotificationKind.ADMIN_PARCEL_STUCK)).toBe(0);
    await db.shipment.update({
      where: { id: order.shipmentId },
      data: { statusChangedAt: new Date(Date.now() - 6 * day) },
    });
    await sync();
    await sync();
    await deliver();
    expect(toOwnerAbout(order.number).map(({ subject }) => subject)).toEqual([
      `[3DP] Paczka stoi w miejscu: zamówienie ${order.number}`,
    ]);
    expect(await problemOf(order.number)).toBe("stuck");
    await update(order, ShipmentStatus.IN_TRANSIT);
    expect(await problemOf(order.number)).toBeNull();
  });

  it("is not reported when it moved before the e-mail left", async () => {
    const order = await sent();
    await db.shipment.update({
      where: { id: order.shipmentId },
      data: { statusChangedAt: new Date(Date.now() - 6 * day) },
    });
    await db.notification.create({
      data: { dedupeKey: `stuck:${order.id}`, orderId: order.id, kind: "ADMIN_PARCEL_STUCK" },
    });
    await update(order, ShipmentStatus.IN_TRANSIT);
    await deliver();
    expect(toOwnerAbout(order.number)).toHaveLength(0);
  });

  it("is never one with a number entered by hand", async () => {
    const order = await sent();
    await db.shipment.update({
      where: { id: order.shipmentId },
      data: { provider: "manual", statusChangedAt: new Date(Date.now() - 30 * day) },
    });
    await syncShipments(new Date());
    expect(await queued(order.id, NotificationKind.ADMIN_PARCEL_STUCK)).toBe(0);
    expect(await problemOf(order.number)).toBeNull();
  });
});
