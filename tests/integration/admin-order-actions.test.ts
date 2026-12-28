import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), revalidatePath }));

import { POST as labelPost } from "@/app/api/admin/orders/[id]/label/route";
import type { Prisma } from "@/generated/prisma/client";
import {
  DiscountType,
  NotificationKind,
  NotificationStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductAvailability,
  ShipmentStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import * as audit from "@/lib/admin/audit";
import {
  cancel,
  confirmTransfer,
  markDelivered,
  resendEmail,
  shipManually,
  shipWithBroker,
  startProgress,
  switchMockShipment,
  writeToCustomer,
} from "@/lib/admin/order-change-actions";
import { getAdminOrder } from "@/lib/admin/order-details";
import * as passwordCheck from "@/lib/auth/password-check";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { orderNotificationKey } from "@/lib/notifications/keys";
import { deliverNotification } from "@/lib/notifications/orders";
import { retryNotifications } from "@/lib/notifications/retry";
import { anonymizeOrder } from "@/lib/orders/anonymize";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import * as paymentRegistry from "@/lib/payments/registry";
import type { PaymentProvider, PaymentStatusCheck } from "@/lib/payments/types";
import * as orderEmailData from "@/lib/email/order-email-data";
import { markNotOrdered, type NotOrderedScope } from "@/lib/shipping/not-ordered";
import * as shippingRegistry from "@/lib/shipping/registry";
import type { CreateShipmentInput } from "@/lib/shipping/types";
import * as shippingLease from "@/lib/shipping/shipping-lease";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

const { acquireShippingLease, endShippingLease, leaseMs, leaseRenewMs } = shippingLease;

const domain = "admin-order-actions.example.com";
const emailHmac = "admin-order-actions-test";
const code = "ADMINORDERACTIONS";
const ip = "203.0.113.79";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let customer: { userId: string; cookie: string };
let mails: MailMessage[] = [];
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

async function removeFixtures() {
  const orders = await db.order.findMany({ where: { emailHmac }, select: { id: true } });
  const orderId = { in: orders.map(({ id }) => id) };
  await db.auditLog.deleteMany({ where: { entityId: orderId } });
  await db.notification.deleteMany({ where: { orderId } });
  await db.discountRedemption.deleteMany({ where: { orderId } });
  await db.discountCode.deleteMany({ where: { code: { startsWith: code } } });
  await db.orderEvent.deleteMany({ where: { orderId } });
  await db.shipment.deleteMany({ where: { orderId } });
  await db.payment.deleteMany({ where: { orderId } });
  await db.orderItem.deleteMany({ where: { orderId } });
  await db.order.deleteMany({ where: { id: orderId } });
  await db.webhookEvent.deleteMany({
    where: { provider: "p24", externalId: { startsWith: code } },
  });
  await removeUsers(`@${domain}`);
}

beforeAll(async () => {
  await removeFixtures();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  customer = await signedInCustomer();
});
afterAll(removeFixtures);

beforeEach(async () => {
  vi.restoreAllMocks();
  revalidatePath.mockClear();
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  actAs(admin.cookie);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const muteErrors = () => vi.spyOn(console, "error").mockImplementation(() => undefined);

let counter = 0;
function createOrder({
  availability = ProductAvailability.READY,
  ...data
}: Partial<Prisma.OrderUncheckedCreateInput> & {
  availability?: ProductAvailability | null;
} = {}) {
  return db.order.create({
    data: {
      status: OrderStatus.PAID,
      accessTokenHash: randomBytes(32).toString("hex"),
      accessTokenExpiresAt: new Date(Date.now() + 86_400_000),
      email: `klient.${++counter}.${Date.now()}@${domain}`,
      emailHmac,
      phone: "600100200",
      customerName: "Marek Wiśniewski",
      shippingCarrier: ShippingCarrier.INPOST_LOCKER,
      shippingName: "InPost Paczkomat",
      pickupPointId: "MCK01A",
      shippingGross: 0,
      shippingVatRate: 23,
      itemsGross: 5000,
      totalGross: 5000,
      estimatedDispatchDays: 2,
      paymentMethod: PaymentMethod.ONLINE,
      items: {
        create: {
          sku: "ADMIN-ACTIONS-1",
          name: "Uchwyt",
          quantity: 1,
          unitGross: 5000,
          regularUnitGross: 5000,
          vatRate: 23,
          lineTotalGross: 5000,
          dispatchDays: 2,
          availability,
        },
      },
      ...data,
    },
  });
}

const transferOrder = (status: OrderStatus, payment: PaymentStatus = PaymentStatus.PENDING) =>
  createOrder({
    status,
    paymentMethod: PaymentMethod.BANK_TRANSFER,
    payments: {
      create: { method: "BANK_TRANSFER", provider: "manual", amountGross: 5000, status: payment },
    },
  });

const state = (id: string) =>
  db.order.findUniqueOrThrow({
    where: { id },
    include: {
      events: { orderBy: { createdAt: "asc" } },
      payments: true,
      shipment: true,
      notifications: true,
    },
  });
const audits = (entityId: string) =>
  db.auditLog.findMany({ where: { entityId }, orderBy: { createdAt: "asc" } });

const refused = (error: string) => ({ ok: false, error });

describe("access", () => {
  it("refuses everyone but an admin and changes nothing", async () => {
    const order = await createOrder();
    const input = { orderId: order.id };
    for (const cookie of [undefined, customer.cookie]) {
      actAs(cookie);
      for (const answer of [
        await startProgress(input),
        await cancel(input),
        await confirmTransfer(input),
        await markDelivered(input),
        await shipWithBroker(input),
        await shipManually({ ...input, trackingNumber: "12345678" }),
        await writeToCustomer({ ...input, message: "Hej" }),
        await resendEmail({ ...input, emailId: "x" }),
      ]) {
        expect(answer).toEqual(refused("unauthorized"));
      }
    }
    await expect(state(order.id)).resolves.toMatchObject({ status: "PAID", events: [] });
    expect(mails).toEqual([]);
  });

  it("answers not_found for an unknown order", async () => {
    const input = { orderId: "missing" };
    for (const answer of [
      await startProgress(input),
      await cancel(input),
      await confirmTransfer(input),
      await shipWithBroker(input),
      await writeToCustomer({ ...input, message: "Hej" }),
      await resendEmail({ ...input, emailId: "x" }),
    ]) {
      expect(answer).toEqual(refused("not_found"));
    }
  });
});

describe("startProgress", () => {
  it("moves a paid order on, with an event, an audit row and fresh counters", async () => {
    const order = await createOrder();
    await expect(startProgress({ orderId: order.id })).resolves.toEqual({ ok: true, data: null });

    const after = await state(order.id);
    expect(after.status).toBe("IN_PROGRESS");
    expect(after.events).toMatchObject([
      { type: "STATUS_IN_PROGRESS", actor: `admin:${admin.userId}` },
    ]);
    await expect(audits(order.id)).resolves.toMatchObject([
      {
        actorId: admin.userId,
        ip,
        action: "order.status_change",
        before: { status: "PAID" },
        after: { status: "IN_PROGRESS" },
      },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/admin", "layout");
    // A ready product leaves within two days: no e-mail in between.
    expect(mails).toEqual([]);
    expect(after.notifications).toEqual([]);
  });

  it("writes to a customer waiting for a made-to-order product, once", async () => {
    const order = await createOrder({ availability: ProductAvailability.MADE_TO_ORDER });
    const answers = await Promise.all([
      startProgress({ orderId: order.id }),
      startProgress({ orderId: order.id }),
    ]);
    expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
    expect(answers).toContainEqual(refused("status_changed"));
    expect(mails).toMatchObject([
      { to: order.email, subject: `Zamówienie ${order.number} w realizacji – 3DP` },
    ]);
    await expect(audits(order.id)).resolves.toHaveLength(1);
  });

  it("keeps the old status when the audit row cannot be written", async () => {
    const order = await createOrder({ availability: ProductAvailability.MADE_TO_ORDER });
    muteErrors();
    vi.spyOn(audit, "recordAudit").mockRejectedValueOnce(new Error("audit failed"));
    await expect(startProgress({ orderId: order.id })).resolves.toEqual(refused("server_error"));
    await expect(state(order.id)).resolves.toMatchObject({
      status: "PAID",
      events: [],
      notifications: [],
    });
    expect(mails).toEqual([]);
  });

  it("refuses an order that is not paid", async () => {
    const order = await createOrder({ status: "AWAITING_PAYMENT" });
    await expect(startProgress({ orderId: order.id })).resolves.toEqual(refused("status_changed"));
  });
});

describe("cancel", () => {
  it("cancels an unpaid order, frees the code and writes a neutral e-mail", async () => {
    const order = await transferOrder("AWAITING_PAYMENT");
    const discount = await db.discountCode.create({
      data: { code, type: DiscountType.PERCENT, value: 10, usedCount: 1 },
    });
    await db.discountRedemption.create({
      data: { discountCodeId: discount.id, orderId: order.id, emailHmac },
    });

    await expect(cancel({ orderId: order.id })).resolves.toEqual({ ok: true, data: null });

    const after = await state(order.id);
    expect(after.status).toBe("CANCELLED");
    expect(after.payments).toMatchObject([{ status: "FAILED" }]);
    expect(after.events).toMatchObject([
      { type: "STATUS_CANCELLED", actor: `admin:${admin.userId}` },
    ]);
    await expect(
      db.discountCode.findUniqueOrThrow({ where: { id: discount.id } }),
    ).resolves.toMatchObject({ usedCount: 0 });
    await expect(audits(order.id)).resolves.toMatchObject([
      { action: "order.cancel", before: { status: "AWAITING_PAYMENT" } },
    ]);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toBe(order.email);
    expect(mails[0]?.text).not.toMatch(/termin/i);

    // The transfer came after all: the order returns and takes the code use back.
    await expect(confirmTransfer({ orderId: order.id })).resolves.toEqual({
      ok: true,
      data: { restored: true },
    });
    await expect(state(order.id)).resolves.toMatchObject({ status: "PAID" });
    await expect(
      db.discountCode.findUniqueOrThrow({ where: { id: discount.id } }),
    ).resolves.toMatchObject({ usedCount: 1 });
  });

  it("ends paid with the code in use when the transfer is confirmed at the same time", async () => {
    const order = await transferOrder("AWAITING_PAYMENT");
    const discount = await db.discountCode.create({
      data: { code: `${code}RACE`, type: DiscountType.PERCENT, value: 10, usedCount: 1 },
    });
    await db.discountRedemption.create({
      data: { discountCodeId: discount.id, orderId: order.id, emailHmac },
    });
    const [cancelled, confirmed] = await Promise.all([
      cancel({ orderId: order.id }),
      confirmTransfer({ orderId: order.id }),
    ]);
    // Either the payment was first, or it brought the cancelled order back.
    expect(confirmed).toEqual({ ok: true, data: { restored: cancelled.ok } });
    await expect(state(order.id)).resolves.toMatchObject({
      status: "PAID",
      payments: [{ status: "SUCCEEDED" }],
    });
    await expect(
      db.discountCode.findUniqueOrThrow({ where: { id: discount.id } }),
    ).resolves.toMatchObject({ usedCount: 1 });
    await expect(audits(order.id)).resolves.toHaveLength(cancelled.ok ? 2 : 1);
  });

  it("refuses a paid order", async () => {
    const order = await createOrder({ status: "PAID" });
    await expect(cancel({ orderId: order.id })).resolves.toEqual(refused("status_changed"));
    await expect(state(order.id)).resolves.toMatchObject({ status: "PAID" });
  });

  describe("with an online payment", () => {
    const awaitingOnline = async () => {
      const externalId = `${code}-${randomBytes(6).toString("hex")}`;
      const order = await createOrder({
        status: "AWAITING_PAYMENT",
        payments: { create: { method: "ONLINE", provider: "p24", externalId, amountGross: 5000 } },
      });
      return { order, externalId };
    };
    const operatorSays = (answer: () => Promise<PaymentStatusCheck>) => {
      const provider = { id: "p24", getPaymentStatus: answer } as unknown as PaymentProvider;
      vi.spyOn(paymentRegistry, "getPaymentProviderById").mockReturnValue(provider);
    };

    it("keeps an order whose payment notification is late", async () => {
      const { order, externalId } = await awaitingOnline();
      operatorSays(async () => ({
        kind: "paid",
        eventId: externalId,
        amountGross: 5000,
        currency: "PLN",
      }));
      await expect(cancel({ orderId: order.id })).resolves.toEqual(refused("paid_meanwhile"));
      const after = await state(order.id);
      expect(after.status).toBe("PAID");
      expect(after.events.map(({ type }) => type)).toEqual(["PAID"]);
      await expect(audits(order.id)).resolves.toMatchObject([
        {
          action: "order.payment_found",
          before: { status: "AWAITING_PAYMENT" },
          after: { status: "PAID", amountGross: 5000 },
        },
      ]);
      // The page still shows the old status, so it is read again after a refusal too.
      expect(revalidatePath).toHaveBeenCalled();
    });

    it("does not cancel while the operator holds a wrong amount, also when asked again", async () => {
      const { order, externalId } = await awaitingOnline();
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      operatorSays(async () => ({
        kind: "paid",
        eventId: externalId,
        amountGross: 4000,
        currency: "PLN",
      }));
      for (let attempt = 0; attempt < 2; attempt += 1) {
        await expect(cancel({ orderId: order.id })).resolves.toEqual(refused("payment_problem"));
      }
      await expect(state(order.id)).resolves.toMatchObject({ status: "AWAITING_PAYMENT" });
    });

    it("does not cancel when the operator cannot be asked", async () => {
      const { order } = await awaitingOnline();
      muteErrors();
      operatorSays(async () => {
        throw new Error("timeout");
      });
      await expect(cancel({ orderId: order.id })).resolves.toEqual(refused("payment_check_failed"));
      await expect(state(order.id)).resolves.toMatchObject({ status: "AWAITING_PAYMENT" });
    });
  });
});

describe("confirmTransfer", () => {
  it("pays the order once, however often the button is pressed", async () => {
    const order = await transferOrder("AWAITING_PAYMENT");
    const answers = await Promise.all([
      confirmTransfer({ orderId: order.id }),
      confirmTransfer({ orderId: order.id }),
    ]);
    expect(answers).toContainEqual({ ok: true, data: { restored: false } });
    expect(answers).toContainEqual(refused("already_paid"));

    const after = await state(order.id);
    expect(after).toMatchObject({ status: "PAID", payments: [{ status: "SUCCEEDED" }] });
    expect(after.paidAt).not.toBeNull();
    await expect(audits(order.id)).resolves.toMatchObject([
      {
        action: "order.transfer_confirm",
        before: { status: "AWAITING_PAYMENT" },
        after: { status: "PAID", amountGross: 5000 },
      },
    ]);
    expect(mails.map(({ to }) => to)).toEqual([order.email]);
  });

  it("rolls the payment back when the audit row cannot be written", async () => {
    const order = await transferOrder("AWAITING_PAYMENT");
    muteErrors();
    vi.spyOn(audit, "recordAudit").mockRejectedValueOnce(new Error("audit failed"));
    await expect(confirmTransfer({ orderId: order.id })).resolves.toEqual(refused("server_error"));
    await expect(state(order.id)).resolves.toMatchObject({
      status: "AWAITING_PAYMENT",
      payments: [{ status: "PENDING" }],
    });
    expect(mails).toEqual([]);
  });

  it("refuses an online order and an order without a transfer", async () => {
    const online = await createOrder({
      status: "AWAITING_PAYMENT",
      payments: { create: { method: "ONLINE", provider: "mock", amountGross: 5000 } },
    });
    const noPayment = await createOrder({
      status: "NEW",
      paymentMethod: PaymentMethod.BANK_TRANSFER,
    });
    for (const { id } of [online, noPayment]) {
      await expect(confirmTransfer({ orderId: id })).resolves.toEqual(refused("status_changed"));
    }
  });

  it("never counts a refunded payment a second time", async () => {
    const order = await transferOrder("REFUNDED", PaymentStatus.REFUNDED);
    const { payments } = await state(order.id);
    await expect(
      markOrderPaid({
        payment: { paymentId: payments[0]!.id },
        amountGross: 5000,
        currency: "PLN",
        actorLabel: "webhook:p24",
      }),
    ).resolves.toBe("already_paid");
    await expect(state(order.id)).resolves.toMatchObject({ payments: [{ status: "REFUNDED" }] });
  });
});

describe("shipping", () => {
  it("ships through the broker, warns about a missing weight and gives the label", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const order = await createOrder({ status: "IN_PROGRESS" });
    await expect(shipWithBroker({ orderId: order.id })).resolves.toEqual({
      ok: true,
      data: { unweighedSkus: ["ADMIN-ACTIONS-1"] },
    });
    const after = await state(order.id);
    expect(after).toMatchObject({ status: "SHIPPED", shipment: { provider: "mock" } });
    await expect(audits(order.id)).resolves.toMatchObject([
      {
        action: "order.ship",
        before: { status: "IN_PROGRESS" },
        after: { status: "SHIPPED", provider: "mock" },
      },
    ]);
    expect(mails.map(({ to }) => to)).toEqual([order.email]);
    await expect(shipWithBroker({ orderId: order.id })).resolves.toEqual(
      refused("already_shipped"),
    );

    // The browser learns what it can do, not the broker's ids.
    const details = await getAdminOrder(order.number);
    expect(details?.actions).toMatchObject({ downloadLabel: true, deliver: true, ship: false });
    expect(JSON.stringify(details)).not.toContain(after.shipment!.externalId);

    const label = (cookie: string, site = "same-origin") => {
      const headers = new Headers(requestHeaders({ ip, cookie }));
      headers.set("sec-fetch-site", site);
      return labelPost(
        new Request(`http://localhost:3000/api/admin/orders/${order.id}/label`, {
          method: "POST",
          headers,
        }),
        { params: Promise.resolve({ id: order.id }) },
      );
    };
    expect((await label(customer.cookie)).status).toBe(401);
    expect((await label(admin.cookie, "cross-site")).status).toBe(403);
    const response = await label(admin.cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(await response.text()).toMatch(/^%PDF/);
    expect((await audits(order.id)).at(-1)).toMatchObject({ action: "order.label_download" });
  });

  it("keeps the order when the broker refuses, and logs no customer data", async () => {
    const order = await createOrder();
    const log = muteErrors();
    vi.spyOn(shippingRegistry, "getShippingProvider").mockImplementation(() => {
      throw new Error(`Invalid receiver ${order.email}, ${order.phone}`);
    });
    await expect(shipWithBroker({ orderId: order.id })).resolves.toEqual(refused("provider_error"));
    await expect(state(order.id)).resolves.toMatchObject({ status: "PAID", shipment: null });
    await expect(audits(order.id)).resolves.toEqual([]);
    expect(JSON.stringify(log.mock.calls)).not.toContain(order.email);
    expect(JSON.stringify(log.mock.calls)).not.toContain(order.phone);
  });

  it("ships an order that went from PAID to IN_PROGRESS while the broker was answering", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const order = await createOrder();
    const provider = shippingRegistry.getShippingProvider();
    vi.spyOn(shippingRegistry, "getShippingProvider").mockReturnValue({
      ...provider,
      createShipment: async (input) => {
        await db.order.update({ where: { id: order.id }, data: { status: "IN_PROGRESS" } });
        return provider.createShipment(input);
      },
    });
    await expect(shipWithBroker({ orderId: order.id })).resolves.toMatchObject({ ok: true });
    await expect(state(order.id)).resolves.toMatchObject({ status: "SHIPPED" });
  });

  it("refuses a number entered by hand while the broker is ordering the parcel", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    muteErrors();
    const order = await createOrder();
    const manual = { orderId: order.id, trackingNumber: "12345678" };
    const provider = shippingRegistry.getShippingProvider();
    const during: unknown[] = [];
    let failure: Error | null = new Error("timeout");
    vi.spyOn(shippingRegistry, "getShippingProvider").mockReturnValue({
      ...provider,
      createShipment: async (input) => {
        during.push(await shipManually(manual));
        if (failure) throw failure;
        return provider.createShipment(input);
      },
    });
    await expect(shipWithBroker({ orderId: order.id })).resolves.toEqual(refused("provider_error"));
    // After a timeout the parcel may exist, so only the broker may be asked again.
    await expect(shipManually(manual)).resolves.toEqual(refused("shipping_in_progress"));
    // A refused second request says nothing about the parcel of the first.
    failure = new Error("refused");
    markNotOrdered(failure, "request");
    await expect(shipWithBroker({ orderId: order.id })).resolves.toEqual(refused("provider_error"));
    await expect(shipManually(manual)).resolves.toEqual(refused("shipping_in_progress"));
    failure = null;
    await expect(shipWithBroker({ orderId: order.id })).resolves.toMatchObject({ ok: true });
    expect(during).toEqual(during.map(() => refused("shipping_in_progress")));
    expect(during).toHaveLength(3);
    await expect(state(order.id)).resolves.toMatchObject({ shipment: { provider: "mock" } });
  });

  it("allows another shipment at once when the broker clearly refused the parcel", async () => {
    muteErrors();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const order = await createOrder();
    vi.spyOn(shippingRegistry, "getShippingProvider").mockReturnValue({
      ...shippingRegistry.getShippingProvider(),
      createShipment: async () => {
        const refusal = new Error("refused");
        markNotOrdered(refusal, "attempt");
        throw refusal;
      },
    });
    await expect(shipWithBroker({ orderId: order.id })).resolves.toEqual(refused("provider_error"));
    await expect(
      shipManually({ orderId: order.id, trackingNumber: "12345678" }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("records a number entered by hand; the order is then delivered without an e-mail", async () => {
    const order = await createOrder();
    for (const bad of [
      { trackingNumber: "12" },
      { trackingNumber: "12345678", trackingUrl: "javascript:alert(1)" },
    ]) {
      await expect(shipManually({ orderId: order.id, ...bad })).resolves.toEqual(
        refused("invalid_input"),
      );
    }
    await expect(
      shipManually({ orderId: order.id, trackingNumber: " 12345678 " }),
    ).resolves.toMatchObject({ ok: true });
    await expect(state(order.id)).resolves.toMatchObject({
      status: "SHIPPED",
      shipment: { provider: "manual", trackingNumber: "12345678" },
    });
    expect(mails).toHaveLength(1);

    await expect(markDelivered({ orderId: order.id })).resolves.toMatchObject({ ok: true });
    const after = await state(order.id);
    expect(after).toMatchObject({ status: "DELIVERED", shipment: { status: "DELIVERED" } });
    expect(after.events.map(({ type }) => type)).toEqual(["STATUS_SHIPPED", "STATUS_DELIVERED"]);
    expect((await audits(order.id)).map(({ action }) => action)).toEqual([
      "order.ship",
      "order.status_change",
    ]);
    expect(mails).toHaveLength(1);
  });
});

describe("shipping races", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    muteErrors();
  });

  const parcel = (externalId: string) => ({ externalId, trackingNumber: null, trackingUrl: null });
  const refusal = (scope: NotOrderedScope = "request") => {
    const error = new Error("refused");
    markNotOrdered(error, scope);
    return error;
  };
  const manual = (orderId: string) => shipManually({ orderId, trackingNumber: "12345678" });

  // A broker whose answers the test gives, one request at a time.
  function heldBroker() {
    const requests: PromiseWithResolvers<ReturnType<typeof parcel>>[] = [];
    const inputs: CreateShipmentInput[] = [];
    vi.spyOn(shippingRegistry, "getShippingProvider").mockReturnValue({
      ...shippingRegistry.getShippingProvider(),
      createShipment: (input) => {
        inputs.push(input);
        const answer = Promise.withResolvers<ReturnType<typeof parcel>>();
        requests.push(answer);
        return answer.promise;
      },
    });
    const asked = (count: number) => vi.waitFor(() => expect(requests).toHaveLength(count), 5_000);
    return { requests, inputs, asked };
  }

  it("asks the broker under a lease of its own after another request was refused", async () => {
    const order = await createOrder();
    const { requests, asked } = heldBroker();
    const first = shipWithBroker({ orderId: order.id });
    await asked(1);
    const acquire = vi.spyOn(shippingLease, "acquireShippingLease");
    const second = shipWithBroker({ orderId: order.id });
    // The second request found the lease taken and waits instead of asking beside the first.
    await vi.waitFor(() => {
      expect(acquire.mock.settledResults).toContainEqual({ type: "fulfilled", value: "busy" });
    }, 5_000);
    expect(requests).toHaveLength(1);
    requests[0]!.reject(refusal());
    await expect(first).resolves.toEqual(refused("provider_error"));
    await asked(2);
    await expect(manual(order.id)).resolves.toEqual(refused("shipping_in_progress"));
    requests[1]!.resolve(parcel(`race-${order.id}`));
    await expect(second).resolves.toMatchObject({ ok: true });
    await expect(state(order.id)).resolves.toMatchObject({
      shipment: { externalId: `race-${order.id}` },
      shippingLeaseToken: null,
      shippingUncertainAt: null,
    });
  });

  it("refuses a second request while the first one keeps running", async () => {
    const order = await createOrder();
    const { requests, asked } = heldBroker();
    const first = shipWithBroker({ orderId: order.id });
    await asked(1);
    await expect(shipWithBroker({ orderId: order.id })).resolves.toEqual(
      refused("shipping_in_progress"),
    );
    expect(requests).toHaveLength(1);
    requests[0]!.resolve(parcel(`slow-${order.id}`));
    await expect(first).resolves.toMatchObject({ ok: true });
  }, 15_000);

  it("protects a retry made just before the earlier doubt runs out, however slow it is", async () => {
    const order = await createOrder();
    const doubt = new Date(Date.now() - 5 * 60_000 + 2_000);
    await db.order.update({ where: { id: order.id }, data: { shippingUncertainAt: doubt } });
    const { requests, asked } = heldBroker();
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const retry = shipWithBroker({ orderId: order.id });
    await asked(1);
    // Longer than the lease and than the time a doubt holds.
    for (let passed = 0; passed < 3 * leaseMs; passed += leaseRenewMs) {
      vi.advanceTimersByTime(leaseRenewMs);
      // More than the previous renewal left.
      const before = Date.now() + leaseMs - leaseRenewMs;
      await vi.waitFor(async () => {
        expect((await state(order.id)).shippingLeaseUntil?.getTime()).toBeGreaterThan(before);
      }, 5_000);
    }
    await expect(manual(order.id)).resolves.toEqual(refused("shipping_in_progress"));
    await expect(acquireShippingLease(order.id, ["PAID"])).resolves.toBe("busy");
    // Were the process to stop now, the doubt would hold from the last renewal.
    expect((await state(order.id)).shippingUncertainAt!.getTime()).toBeGreaterThan(
      Date.now() - 2 * leaseRenewMs,
    );

    requests[0]!.reject(refusal());
    await expect(retry).resolves.toEqual(refused("provider_error"));
    await expect(state(order.id)).resolves.toMatchObject({
      shippingLeaseUntil: null,
      shippingUncertainAt: doubt,
    });
    // The doubt is old by now, so the owner may go on, and the history says what to check.
    await expect(manual(order.id)).resolves.toMatchObject({ ok: true });
    expect((await state(order.id)).events.map(({ type }) => type).sort()).toEqual([
      "SHIPPING_UNCERTAIN",
      "STATUS_SHIPPED",
    ]);
  }, 20_000);

  it("repeats the attempt after an unclear answer and starts a new one after a refusal", async () => {
    const order = await createOrder();
    const { requests, inputs, asked } = heldBroker();
    const answers = [new Error("timeout"), refusal(), refusal("attempt")];
    for (const [index, answer] of answers.entries()) {
      const request = shipWithBroker({ orderId: order.id });
      await asked(index + 1);
      requests[index]!.reject(answer);
      await expect(request).resolves.toEqual(refused("provider_error"));
    }
    await expect(state(order.id)).resolves.toMatchObject({ shippingUncertainAt: null });
    const last = shipWithBroker({ orderId: order.id });
    await asked(4);
    requests[3]!.resolve(parcel(`attempt-${order.id}`));
    await expect(last).resolves.toMatchObject({ ok: true });
    const [first, second, third, fourth] = inputs.map(({ attemptKey }) => attemptKey);
    expect(first).toBeTruthy();
    expect([second, third]).toEqual([first, first]);
    expect(fourth).not.toBe(first);
  });

  it.each([
    { late: "the same parcel", ids: ["one", "one"], reported: [] },
    { late: "another parcel", ids: ["one", "two"], reported: ["UNRECORDED_PARCEL"] },
  ])("saves the answer of a stalled request, then meets $late", async ({ ids, reported }) => {
    const order = await createOrder();
    const { requests, asked } = heldBroker();
    const stalled = shipWithBroker({ orderId: order.id });
    await asked(1);
    await db.order.update({
      where: { id: order.id },
      data: { shippingLeaseUntil: new Date(Date.now() - 1) },
    });
    const current = shipWithBroker({ orderId: order.id });
    await asked(2);
    requests[0]!.resolve(parcel(`${ids[0]}-${order.id}`));
    await expect(stalled).resolves.toMatchObject({ ok: true });
    requests[1]!.resolve(parcel(`${ids[1]}-${order.id}`));
    await expect(current).resolves.toEqual(refused("already_shipped"));
    const after = await state(order.id);
    expect(after.shipment).toMatchObject({ externalId: `one-${order.id}` });
    expect(after.events.map(({ type }) => type)).toEqual(["STATUS_SHIPPED", ...reported]);
  });

  it("lets only its owner end a lease", async () => {
    const order = await createOrder();
    const stalled = await acquireShippingLease(order.id, ["PAID"]);
    await db.order.update({
      where: { id: order.id },
      data: { shippingLeaseUntil: new Date(Date.now() - 1) },
    });
    const current = await acquireShippingLease(order.id, ["PAID"]);
    if (typeof stalled === "string" || typeof current === "string") throw new Error("no lease");
    await endShippingLease(stalled, "attempt");
    await expect(state(order.id)).resolves.toMatchObject({ shippingLeaseToken: current.token });
    await expect(manual(order.id)).resolves.toEqual(refused("shipping_in_progress"));
  });

  it("reports a bought parcel when the order got another shipment meanwhile", async () => {
    const order = await createOrder();
    const { requests, asked } = heldBroker();
    const broker = shipWithBroker({ orderId: order.id });
    await asked(1);
    // A process that stood still so long that its lease and the doubt ran out.
    const past = new Date(Date.now() - 3_600_000);
    await db.order.update({
      where: { id: order.id },
      data: { shippingLeaseUntil: past, shippingUncertainAt: past },
    });
    await expect(manual(order.id)).resolves.toMatchObject({ ok: true });
    mails = [];
    requests[0]!.resolve(parcel(`stray-${order.id}`));
    await expect(broker).resolves.toEqual(refused("already_shipped"));

    const after = await state(order.id);
    expect(after.shipment).toMatchObject({ provider: "manual" });
    expect(after.events.at(-1)).toMatchObject({
      type: "UNRECORDED_PARCEL",
      message: `mock stray-${order.id}`,
    });
    expect((await audits(order.id)).at(-1)).toMatchObject({
      action: "order.parcel_unrecorded",
      after: { provider: "mock", externalId: `stray-${order.id}` },
    });
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).not.toBe(order.email);
    expect(mails[0]!.text).toContain(`stray-${order.id}`);
    expect(mails[0]!.text).not.toContain(order.email);
  });

  it("reports a bought parcel of an order that may no longer be sent", async () => {
    const order = await createOrder();
    const { requests, asked } = heldBroker();
    const broker = shipWithBroker({ orderId: order.id });
    await asked(1);
    await db.order.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
    requests[0]!.resolve(parcel(`refunded-${order.id}`));
    await expect(broker).resolves.toMatchObject({ ok: false });
    await expect(state(order.id)).resolves.toMatchObject({
      status: "REFUNDED",
      shipment: null,
      events: [{ type: "UNRECORDED_PARCEL" }],
      notifications: [{ kind: "ADMIN_UNRECORDED_PARCEL", status: "SENT" }],
    });
  });
});

describe("writeToCustomer", () => {
  const message = "Czy kolor czarny jest w porządku?";

  it("sends the text with a copy to the owner and stores only the fact", async () => {
    const order = await createOrder();
    await expect(writeToCustomer({ orderId: order.id, message })).resolves.toEqual({
      ok: true,
      data: { copySent: true },
    });
    expect(mails.map(({ to }) => to)).toEqual([order.email, process.env.ADMIN_NOTIFY_EMAIL]);
    for (const mail of mails) expect(mail.text).toContain(message);

    const after = await state(order.id);
    const rows = await audits(order.id);
    expect(after.events).toMatchObject([{ type: "MESSAGE_SENT", actor: `admin:${admin.userId}` }]);
    expect(rows).toMatchObject([{ action: "order.message_send" }]);
    expect(JSON.stringify([after, rows])).not.toContain("kolor");
  });

  it("reports a refused message and never logs it or the address", async () => {
    const order = await createOrder();
    const log = muteErrors();
    vi.spyOn(mailer, "send").mockRejectedValue(new Error(`550 <${order.email}> unknown`));
    await expect(writeToCustomer({ orderId: order.id, message })).resolves.toEqual(
      refused("email_failed"),
    );
    await expect(state(order.id)).resolves.toMatchObject({ events: [{ type: "MESSAGE_FAILED" }] });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain(order.email);
    expect(logged).not.toContain("kolor");
  });

  it("tells the admin when only the copy failed", async () => {
    const order = await createOrder();
    muteErrors();
    vi.spyOn(mailer, "send").mockImplementation(async ({ to }) => {
      if (to !== order.email) throw new Error("full");
    });
    await expect(writeToCustomer({ orderId: order.id, message })).resolves.toEqual({
      ok: true,
      data: { copySent: false },
    });
  });

  it("refuses an empty text and a customer whose data is gone", async () => {
    const order = await createOrder();
    await expect(writeToCustomer({ orderId: order.id, message: "  " })).resolves.toEqual(
      refused("invalid_input"),
    );
    await db.$transaction((tx) =>
      anonymizeOrder(tx, { id: order.id, wantsInvoice: false, userId: null }, new Date()),
    );
    await expect(writeToCustomer({ orderId: order.id, message })).resolves.toEqual(
      refused("customer_removed"),
    );
    expect(mails).toEqual([]);
  });
});

describe("failed e-mails", () => {
  const failedEmail = (orderId: string, kind: NotificationKind) =>
    db.notification.create({
      data: {
        dedupeKey: orderNotificationKey(kind, orderId),
        orderId,
        kind,
        status: NotificationStatus.FAILED,
        attempts: 6,
      },
    });

  it("lists a failed e-mail and sends it again, once", async () => {
    const order = await createOrder();
    const email = await failedEmail(order.id, "ORDER_PAID");
    await expect(getAdminOrder(order.number)).resolves.toMatchObject({
      failedEmails: [{ id: email.id, kind: "ORDER_PAID" }],
    });

    const input = { orderId: order.id, emailId: email.id };
    await expect(resendEmail(input)).resolves.toEqual({ ok: true, data: null });
    await expect(resendEmail(input)).resolves.toEqual(refused("email_not_failed"));
    expect(mails.map(({ to }) => to)).toEqual([order.email]);
    await expect(getAdminOrder(order.number)).resolves.toMatchObject({ failedEmails: [] });
    await expect(audits(order.id)).resolves.toMatchObject([
      { action: "order.email_resend", after: { kind: "ORDER_PAID" } },
    ]);
  });

  it("keeps it on the list when the mail server refuses again", async () => {
    const order = await createOrder();
    const email = await failedEmail(order.id, "ORDER_PAID");
    muteErrors();
    vi.spyOn(mailer, "send").mockRejectedValue(new Error("down"));
    await expect(resendEmail({ orderId: order.id, emailId: email.id })).resolves.toEqual(
      refused("email_failed"),
    );
    await expect(getAdminOrder(order.number)).resolves.toMatchObject({
      failedEmails: [{ id: email.id }],
    });
  });

  it("sends one copy when two admins press the button together", async () => {
    const order = await createOrder();
    const email = await failedEmail(order.id, "ORDER_PAID");
    const input = { orderId: order.id, emailId: email.id };
    const answers = await Promise.all([resendEmail(input), resendEmail(input)]);
    expect(answers).toContainEqual({ ok: true, data: null });
    expect(answers).toContainEqual(refused("email_not_failed"));
    expect(mails).toHaveLength(1);
    await expect(state(order.id)).resolves.toMatchObject({ events: [{ type: "EMAIL_RESENT" }] });
    expect((await state(order.id)).events).toHaveLength(1);
  });

  it("neither offers nor retries an e-mail that is no longer true", async () => {
    const order = await createOrder({ status: "SHIPPED" });
    await failedEmail(order.id, "ORDER_IN_PROGRESS");
    await failedEmail(order.id, "ORDER_CANCELLED");
    await db.notification.updateMany({ where: { orderId: order.id }, data: { attempts: 1 } });
    await expect(getAdminOrder(order.number)).resolves.toMatchObject({ failedEmails: [] });
    await retryNotifications(new Date(Date.now() + 3_600_000));
    // Also when the status changed after the e-mail was chosen.
    await expect(deliverNotification(order.id, "ORDER_CANCELLED")).resolves.toBe("skipped");
    expect(mails.filter(({ to }) => to === order.email)).toEqual([]);
  });

  it("drops an e-mail that stops being true while it is being written", async () => {
    const order = await createOrder({ status: "IN_PROGRESS" });
    const load = orderEmailData.loadOrderEmailContext;
    vi.spyOn(orderEmailData, "loadOrderEmailContext").mockImplementationOnce(async (orderId) => {
      const context = await load(orderId);
      await db.order.update({ where: { id: orderId }, data: { status: "SHIPPED" } });
      return context;
    });
    await expect(deliverNotification(order.id, "ORDER_IN_PROGRESS")).resolves.toBe("skipped");
    expect(mails).toEqual([]);
    await expect(state(order.id)).resolves.toMatchObject({
      notifications: [{ status: "PENDING" }],
    });
  });

  it("refuses an e-mail of another order and a cancellation that is no longer true", async () => {
    const order = await createOrder();
    const other = await createOrder();
    const foreign = await failedEmail(other.id, "ORDER_PAID");
    const stale = await failedEmail(order.id, "ORDER_CANCELLED");
    for (const emailId of [foreign.id, stale.id]) {
      await expect(resendEmail({ orderId: order.id, emailId })).resolves.toEqual(
        refused("email_not_failed"),
      );
    }
    expect(mails).toEqual([]);
  });
});

describe("switchMockShipment", () => {
  const shippedOrder = () =>
    createOrder({
      status: "SHIPPED",
      shipment: {
        create: {
          carrier: "INPOST_LOCKER",
          provider: "mock",
          externalId: `mock_shipment_${randomBytes(4).toString("hex")}`,
        },
      },
    });

  it("does not exist outside development", async () => {
    const order = await shippedOrder();
    for (const env of ["test", "production"]) {
      vi.stubEnv("NODE_ENV", env);
      await expect(
        switchMockShipment({ orderId: order.id, status: ShipmentStatus.DELIVERED }),
      ).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    }
    await expect(state(order.id)).resolves.toMatchObject({ status: "SHIPPED" });
  });

  it("plays the carrier in development, for an admin only", async () => {
    const order = await shippedOrder();
    vi.stubEnv("NODE_ENV", "development");
    const input = { orderId: order.id, status: ShipmentStatus.DELIVERED };
    actAs(customer.cookie);
    await expect(switchMockShipment(input)).resolves.toEqual(refused("unauthorized"));
    actAs(admin.cookie);
    await expect(switchMockShipment(input)).resolves.toEqual({ ok: true, data: null });
    await expect(state(order.id)).resolves.toMatchObject({
      status: "DELIVERED",
      shipment: { status: "DELIVERED" },
    });
  });
});
