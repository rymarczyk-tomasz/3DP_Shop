import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: vi.fn(),
}));

import {
  InvoiceStatus,
  NotificationKind,
  NotificationStatus,
  OrderStatus,
  PaymentMethod,
} from "@/generated/prisma/enums";
import { correctCustomerData } from "@/lib/admin/order-change-actions";
import { getOrderCorrection } from "@/lib/admin/order-correction";
import { getAdminOrder } from "@/lib/admin/order-details";
import { getPackingSlip } from "@/lib/admin/packing-slip";
import { attachGuestOrders } from "@/lib/auth/sign-in-effects";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { queueInvoice } from "@/lib/invoices/queue";
import { orderNotifications } from "@/lib/notifications/orders";
import { correctOrder, OrderCorrectionError } from "@/lib/orders/correct-order";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { shipOrder } from "@/lib/shipping/ship-order";
import * as shippingRegistry from "@/lib/shipping/registry";
import { acquireShippingLease } from "@/lib/shipping/shipping-lease";
import type { CreateShipmentInput } from "@/lib/shipping/types";
import type { OrderCorrectionData } from "@/lib/validation/order-correction";
import { courierShipping, createBuyer } from "./helpers/buyer";

const buyer = createBuyer("order-correction-test");
const change = { actorLabel: "admin:tester", audit: { actorId: "tester", ip: null } };
const company = {
  nip: "1234563218",
  companyName: "Strzelnica Testowa",
  address: { street: "Leśna 1", postalCode: "00-001", city: "Warszawa" },
};
let mails: MailMessage[] = [];

beforeAll(buyer.create);
beforeEach(() => {
  vi.restoreAllMocks();
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
});
afterAll(async () => {
  const orders = await db.order.findMany({
    where: { email: { endsWith: `@${buyer.domain}` } },
    select: { id: true },
  });
  const orderId = { in: orders.map(({ id }) => id) };
  await db.auditLog.deleteMany({ where: { entityId: orderId } });
  await db.invoice.deleteMany({ where: { orderId } });
  await db.newsletterSubscriber.deleteMany({ where: { email: { endsWith: `@${buyer.domain}` } } });
  await buyer.remove();
});

const newEmail = (name: string) => `${name}.${randomUUID()}@${buyer.domain}`;

async function open(number: number) {
  const form = await getOrderCorrection(number);
  if (!form || "refusal" in form) throw new Error("Expected a form");
  return form;
}

type Order = { id: string; number: number };

// Opens the form, changes some of it and saves.
async function correct(order: Order, changes: Partial<OrderCorrectionData>) {
  const { version, values } = await open(order.number);
  const data = { ...values, ...changes } as OrderCorrectionData;
  return correctOrder({ orderId: order.id, version, values: data }, change);
}

const refusalOf = (work: Promise<unknown>) =>
  work.then(
    () => "saved",
    (error: unknown) => (error instanceof OrderCorrectionError ? error.reason : error),
  );

const contactOf = async (id: string) => {
  const { customerName, email, phone } = await db.order.findUniqueOrThrow({ where: { id } });
  return { name: customerName, email, phone };
};

describe("correctOrder", () => {
  it("saves the recipient, the phone and the address, and records only what changed", async () => {
    const order = await buyer.order({ shipping: courierShipping });
    const contact = { ...(await contactOf(order.id)), name: "Anna Poprawna", phone: "601200300" };
    const address = { street: "Poprawna 7", postalCode: "31-002", city: "Kraków" };
    const { changed, emails } = await correct(order, { contact, address });

    expect(changed).toEqual(["name", "phone", "address"]);
    expect(emails).toEqual([]);
    const saved = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved).toMatchObject({
      customerName: "Anna Poprawna",
      phone: "601200300",
      shippingAddress: { ...address, country: "PL" },
      totalGross: order.totalGross,
    });
    // The link stays: the address did not change.
    expect(await findOrderIdByAccessToken(order.accessToken)).toBe(order.id);

    const audit = await db.auditLog.findFirstOrThrow({ where: { entityId: order.id } });
    expect(audit).toMatchObject({
      action: "order.correct",
      after: { changedFields: ["name", "phone", "address"] },
    });
    expect(JSON.stringify(audit)).not.toMatch(/Poprawna|601200300/);
    const details = await getAdminOrder(order.number);
    expect(details?.events[0]).toMatchObject({
      type: "ORDER_CORRECTED",
      fields: ["name", "phone", "address"],
    });
  });

  it("asks the broker about a new parcel locker and refuses an unknown one", async () => {
    const order = await buyer.order();
    expect(await refusalOf(correct(order, { pickupPointId: "NIEMA99" }))).toBe(
      "pickup_point_not_found",
    );
    await correct(order, { pickupPointId: "MCK02A" });
    expect(await db.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({
      pickupPointId: "MCK02A",
      pickupPoint: { id: "MCK02A" },
    });
  });

  it("corrects the rest while the broker does not answer, but not the locker", async () => {
    const order = await buyer.order();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(shippingRegistry, "getShippingProvider").mockImplementation(() => {
      throw new Error("down");
    });
    const contact = { ...(await contactOf(order.id)), phone: "601200301" };
    expect((await correct(order, { contact })).changed).toEqual(["phone"]);
    expect(await refusalOf(correct(order, { pickupPointId: "MCK02A" }))).toBe(
      "pickup_points_unavailable",
    );
  });

  it("does not accept the address of another delivery method", async () => {
    const order = await buyer.order();
    const address = { street: "Obca 1", postalCode: "00-001", city: "Warszawa" };
    expect(await refusalOf(correct(order, { address, pickupPointId: null }))).toBe("order_changed");
  });

  it("refuses a form opened before another admin saved", async () => {
    const order = await buyer.order();
    const { version, values } = await open(order.number);
    const data = (name: string) =>
      ({ ...values, contact: { ...values.contact, name } }) as OrderCorrectionData;
    await correctOrder({ orderId: order.id, version, values: data("Pierwszy Admin") }, change);
    const second = correctOrder(
      { orderId: order.id, version, values: data("Drugi Admin") },
      change,
    );
    expect(await refusalOf(second)).toBe("order_changed");
    expect((await contactOf(order.id)).name).toBe("Pierwszy Admin");
  });

  it("changes nothing when nothing was changed", async () => {
    const order = await buyer.order();
    expect((await correct(order, {})).changed).toEqual([]);
    expect(await db.auditLog.count({ where: { entityId: order.id } })).toBe(0);
  });
});

describe("a corrected e-mail", () => {
  it("shuts the old address out and sends the confirmations to the new one", async () => {
    const wrong = newEmail("zly");
    const right = newEmail("dobry");
    const order = await buyer.order({
      contact: { name: "Jan Testowy", email: wrong, phone: "600100200" },
      consents: { terms: true, privacy: true, newsletter: true },
    });
    await orderNotifications.orderPlaced(order.id);
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.PAID } });
    await orderNotifications.orderPaid(order.id);
    // The stranger at the wrong address has an account and signed in meanwhile.
    const stranger = { id: randomUUID(), email: wrong, emailVerified: true };
    await db.user.create({ data: { ...stranger, name: "Ktoś Obcy" } });
    expect(await attachGuestOrders(stranger)).toBe(1);
    mails = [];

    const contact = { ...(await contactOf(order.id)), email: right.toUpperCase() };
    const { emails } = await correct(order, { contact: { ...contact, email: right } });
    for (const { kind } of emails) expect(kind).not.toMatch(/^ADMIN_/);

    expect(await findOrderIdByAccessToken(order.accessToken)).toBeNull();
    expect(await attachGuestOrders(stranger)).toBe(0);
    expect(await db.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({
      email: right,
      emailHmac: emailHmac(right),
      userId: null,
    });
    const consents = await db.consent.findMany({
      where: { orderId: order.id, type: { in: ["TERMS", "PRIVACY"] } },
    });
    expect(consents.map((consent) => consent.emailHmac)).toEqual([
      emailHmac(right),
      emailHmac(right),
    ]);
    expect(await db.newsletterSubscriber.count({ where: { email: wrong } })).toBe(0);

    const { deliverAll } = await import("@/lib/notifications/orders");
    await deliverAll(emails);
    expect(mails.map(({ to }) => to)).toEqual([right, right]);
    expect(mails.map(({ subject }) => subject)).toEqual([
      expect.stringContaining(String(order.number)),
      expect.stringContaining(String(order.number)),
    ]);
    const token = /\/zamowienie\/([\w-]{43})/.exec(mails[0]?.html ?? "")?.[1] ?? "";
    expect(await findOrderIdByAccessToken(token)).toBe(order.id);
    // The right customer finds it after signing in.
    const customer = { id: randomUUID(), email: right, emailVerified: true };
    await db.user.create({ data: { ...customer, name: "Jan Testowy" } });
    expect(await attachGuestOrders(customer)).toBe(1);

    // A second correction repeats each e-mail once, not once per copy.
    const again = await correct(order, { contact: { ...contact, email: newEmail("inny") } });
    expect(again.emails.map(({ kind }) => kind).sort()).toEqual(["ORDER_PAID", "ORDER_PLACED"]);
  });

  it("leaves the order in the account it was placed in", async () => {
    const userId = await buyer.customer();
    const order = await buyer.order({}, { userId });
    await correct(order, { contact: { ...(await contactOf(order.id)), email: newEmail("n") } });
    expect(await db.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ userId });
  });

  it("gives an e-mail that failed its attempts back instead of adding a copy", async () => {
    const order = await buyer.order();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mailer, "send").mockRejectedValue(new Error("no such mailbox"));
    await orderNotifications.orderPlaced(order.id);
    await db.notification.updateMany({ where: { orderId: order.id }, data: { attempts: 6 } });
    await correct(order, { contact: { ...(await contactOf(order.id)), email: newEmail("n") } });
    const placed = await db.notification.findMany({
      where: { orderId: order.id, kind: NotificationKind.ORDER_PLACED },
    });
    expect(placed).toHaveLength(1);
    expect(placed[0]).toMatchObject({ status: NotificationStatus.PENDING, attempts: 0 });
  });
});

describe("what blocks a correction", () => {
  const contact = { name: "Ktoś Inny", email: "x@example.com", phone: "600100201" };

  it("a parcel, a finished order and removed data", async () => {
    const order = await buyer.order();
    const { version, values } = await open(order.number);
    const attempt = () =>
      refusalOf(
        correctOrder(
          {
            orderId: order.id,
            version,
            values: { ...values, contact } as OrderCorrectionData,
          },
          change,
        ),
      );
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.CANCELLED } });
    expect(await attempt()).toBe("status_changed");
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.PAID } });
    // The broker is being asked, or gave no clear answer.
    await acquireShippingLease(order.id, [OrderStatus.PAID]);
    expect(await attempt()).toBe("shipping_in_progress");
    await db.order.update({ where: { id: order.id }, data: { shippingLeaseUntil: null } });
    expect(await attempt()).toBe("shipping_in_progress");
    await db.order.update({ where: { id: order.id }, data: { shippingUncertainAt: null } });
    await shipOrder(order.id);
    expect(await attempt()).toBe("already_shipped");
    expect(await getOrderCorrection(order.number)).toEqual({ refusal: "already_shipped" });
  });

  it("an invoice the provider has seen, for the company only", async () => {
    const order = await buyer.order({ invoice: { wantsInvoice: true, ...company } });
    const other = { ...company, companyName: "Strzelnica Poprawiona" };
    expect((await correct(order, { invoice: other })).changed).toEqual(["invoice"]);

    await db.$transaction((tx) => queueInvoice(tx, order.id));
    const { version, values } = await open(order.number);
    await db.invoice.updateMany({
      where: { orderId: order.id },
      data: { status: InvoiceStatus.ISSUED },
    });
    const late = { ...values, invoice: company } as OrderCorrectionData;
    expect(
      await refusalOf(correctOrder({ orderId: order.id, version, values: late }, change)),
    ).toBe("invoice_exists");
    const form = await open(order.number);
    expect(form).toMatchObject({ invoiceLocked: true, values: { invoice: null } });
    const phone = { ...(await contactOf(order.id)), phone: "601200302" };
    expect((await correct(order, { contact: phone })).changed).toEqual(["phone"]);
    expect(await db.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({
      invoiceData: { companyName: "Strzelnica Poprawiona" },
    });
  });

  it("somebody who is not an admin", async () => {
    const order = await buyer.order();
    const { version, values } = await open(order.number);
    expect(await correctCustomerData({ orderId: order.id, version, values })).toEqual({
      ok: false,
      error: "unauthorized",
    });
  });
});

describe("the parcel after a correction", () => {
  it("goes to the data saved while the broker was being asked for its methods", async () => {
    const order = await buyer.order({
      shipping: courierShipping,
      payment: { method: PaymentMethod.BANK_TRANSFER },
    });
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.PAID } });
    const real = shippingRegistry.getShippingProvider();
    const received: CreateShipmentInput[] = [];
    const address = { street: "Nowa 5", postalCode: "30-002", city: "Kraków" };
    await shipOrder(order.id, {
      provider: {
        ...real,
        listMethods: async () => {
          await correct(order, { address });
          return real.listMethods();
        },
        createShipment: async (input) => {
          received.push(input);
          return real.createShipment(input);
        },
      },
    });
    expect(received[0]?.receiver.address).toEqual({ ...address, country: "PL" });
  });
});

describe("getPackingSlip", () => {
  it("lists what goes into the parcel without a price, the e-mail or the phone", async () => {
    const order = await buyer.order();
    expect(await getPackingSlip(order.number)).toBeNull();
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.PAID } });
    const slip = await getPackingSlip(order.number);
    expect(slip).toMatchObject({
      number: order.number,
      recipient: "Jan Testowy",
      items: [{ name: "Uchwyt testowy", sku: "ORDER-CORRECTION-TEST", quantity: 2 }],
      hasRefunds: false,
    });
    expect(slip?.destination).toHaveLength(2);
    expect(JSON.stringify(slip)).not.toMatch(/@|600100200|Gross/);
  });
});
