import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), revalidatePath }));

import { POST as exportPost } from "@/app/api/admin/orders/export/route";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import * as audit from "@/lib/admin/audit";
import { saveOrderNote, searchOrders } from "@/lib/admin/order-actions";
import { getAdminOrder } from "@/lib/admin/order-details";
import { adminOrdersPageSize, listAdminOrders } from "@/lib/admin/orders";
import * as passwordCheck from "@/lib/auth/password-check";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { anonymizeOrder } from "@/lib/orders/anonymize";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

const domain = "admin-orders.example.com";
const ip = "203.0.113.78";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string; email: string };
let customer: { userId: string; cookie: string };
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

async function removeFixtures() {
  // Not by e-mail: one test removes the customer's data.
  const orders = await db.order.findMany({
    where: { emailHmac: "admin-orders-test" },
    select: { id: true },
  });
  const ids = orders.map(({ id }) => id);
  await db.auditLog.deleteMany({ where: { entityId: { in: ids } } });
  await db.orderEvent.deleteMany({ where: { orderId: { in: ids } } });
  await db.payment.deleteMany({ where: { orderId: { in: ids } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: ids } } });
  await db.order.deleteMany({ where: { id: { in: ids } } });
  if (admin) await db.auditLog.deleteMany({ where: { actorId: admin.userId } });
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
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  actAs(admin.cookie);
});

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};

let counter = 0;
function createOrder(data: Partial<Prisma.OrderUncheckedCreateInput> = {}) {
  return db.order.create({
    data: {
      status: OrderStatus.PAID,
      accessTokenHash: randomBytes(32).toString("hex"),
      accessTokenExpiresAt: new Date(Date.now() + 86_400_000),
      email: `klient.${++counter}.${Date.now()}@${domain}`,
      emailHmac: "admin-orders-test",
      phone: "600100200",
      customerName: "Marek Wiśniewski",
      shippingCarrier: ShippingCarrier.INPOST_LOCKER,
      shippingName: "InPost Paczkomat",
      shippingGross: 0,
      shippingVatRate: 23,
      itemsGross: 5000,
      totalGross: 5000,
      estimatedDispatchDays: 2,
      paymentMethod: PaymentMethod.BLIK,
      ...data,
    },
  });
}

describe("listAdminOrders", () => {
  it("counts every status and lists the newest orders of one tab", async () => {
    const before = await listAdminOrders({ page: 1 });
    const ahead = Date.now() + 3_600_000;
    const older = await createOrder({ status: "REFUNDED", createdAt: new Date(ahead) });
    const newer = await createOrder({ status: "REFUNDED", createdAt: new Date(ahead + 1000) });
    await createOrder({ status: "PAID", createdAt: new Date(ahead + 2000) });

    const list = await listAdminOrders({ status: "REFUNDED", page: 1 });

    expect(list.orders.slice(0, 2).map(({ number }) => number)).toEqual([
      newer.number,
      older.number,
    ]);
    expect(list.orders.every(({ status }) => status === "REFUNDED")).toBe(true);
    expect(list.orders[0]?.customerName).toBe("Marek W.");
    expect(list.counts.REFUNDED - before.counts.REFUNDED).toBe(2);
    expect(list.counts.PAID - before.counts.PAID).toBe(1);
    expect(list.total - before.total).toBe(3);
  });

  it("splits orders into pages without gaps, also when they share a time", async () => {
    const createdAt = new Date(Date.now() + 7_200_000);
    const created = [];
    for (let index = 0; index <= adminOrdersPageSize; index += 1) {
      created.push((await createOrder({ status: "CANCELLED", createdAt })).number);
    }
    const first = await listAdminOrders({ status: "CANCELLED", page: 1 });
    const second = await listAdminOrders({ status: "CANCELLED", page: 2 });
    const numbers = [...first.orders, ...second.orders].map(({ number }) => number);

    expect(first.orders).toHaveLength(adminOrdersPageSize);
    expect(numbers.slice(0, created.length)).toEqual(created.reverse());
    // A page past the end shows the last one.
    const past = await listAdminOrders({ status: "CANCELLED", page: 9999 });
    expect(past.page).toBe(past.totalPages);
    expect(past.orders.length).toBeGreaterThan(0);
  });
});

describe("searchOrders", () => {
  it("refuses everyone but an admin with 2FA", async () => {
    for (const cookie of [undefined, customer.cookie]) {
      actAs(cookie);
      await expect(searchOrders({ phrase: "Marek" })).resolves.toEqual({
        ok: false,
        error: "unauthorized",
      });
    }
  });

  it("finds an order by number, by a part of the name and by e-mail", async () => {
    const tag = randomBytes(4).toString("hex");
    const order = await createOrder({
      customerName: `Łucja Żak${tag}`,
      email: `lucja_${tag}@${domain}`,
    });
    // "_" is a wildcard in LIKE: this one must not match the address above.
    await createOrder({ email: `lucjaX${tag}@${domain}` });

    for (const phrase of [
      String(order.number),
      ` #${order.number} `,
      `żak${tag.toUpperCase()}`,
      `LUCJA_${tag}@`,
    ]) {
      const result = await searchOrders({ phrase });
      expect(result.ok && result.data.orders.map(({ number }) => number), phrase).toContain(
        order.number,
      );
    }
    const byEmail = await searchOrders({ phrase: `lucja_${tag}` });
    expect(byEmail.ok && byEmail.data.orders).toHaveLength(1);
  });

  it("rejects a phrase that would match nearly everything", async () => {
    for (const phrase of ["", " ", "a", "a".repeat(101)]) {
      await expect(searchOrders({ phrase })).resolves.toEqual({
        ok: false,
        error: "invalid_input",
      });
    }
  });
});

describe("getAdminOrder", () => {
  it("returns the snapshot, the payments and the history with the admin's name", async () => {
    const order = await createOrder({
      userId: customer.userId,
      pickupPoint: {
        id: "GDA12A",
        name: "Paczkomat GDA12A",
        address: { street: "Długa 1", postalCode: "80-001", city: "Gdańsk", country: "PL" },
      },
      wantsInvoice: true,
      invoiceData: { companyName: "Firma", nip: "5260250274" },
      items: {
        create: {
          sku: "ADMIN-ORDERS-1",
          name: "Uchwyt",
          quantity: 2,
          unitGross: 2500,
          regularUnitGross: 2500,
          vatRate: 23,
          lineTotalGross: 5000,
          dispatchDays: 2,
        },
      },
      payments: { create: { method: "BLIK", provider: "mock", amountGross: 5000 } },
      events: {
        create: [
          { type: "CREATED", actor: `customer:${customer.userId}`, createdAt: new Date(1000) },
          { type: "STATUS_IN_PROGRESS", actor: `admin:${admin.userId}`, createdAt: new Date(2000) },
          { type: "PAID", actor: "webhook:p24", createdAt: new Date(3000) },
        ],
      },
    });
    const { name } = await db.user.findUniqueOrThrow({ where: { id: admin.userId } });

    const details = await getAdminOrder(order.number);

    expect(details).toMatchObject({
      customer: { name: "Marek Wiśniewski", email: order.email, hasAccount: true },
      deliveryLine: "Paczkomat GDA12A, Długa 1, 80-001 Gdańsk",
      invoice: { companyName: "Firma", nip: "5260250274", address: null },
      items: [{ sku: "ADMIN-ORDERS-1", quantity: 2, lineTotalGross: 5000 }],
      payments: [{ status: "PENDING", amountGross: 5000 }],
      internalNote: "",
    });
    expect(details?.events.map(({ actor }) => actor)).toEqual([
      { kind: "webhook" },
      { kind: "admin", ...(name ? { name } : {}) },
      { kind: "customer" },
    ]);
    // The browser never receives user ids of customers or raw operator data.
    expect(JSON.stringify(details)).not.toContain(customer.userId);
  });

  it("returns null for an unknown number", async () => {
    await expect(getAdminOrder(2_147_483_647)).resolves.toBeNull();
  });
});

describe("saveOrderNote", () => {
  it("saves the note with an audit row and an event that never quote it", async () => {
    const order = await createOrder();
    const note = "Klient prosi o telefon: 600 100 200";

    await expect(saveOrderNote({ orderId: order.id, note: ` ${note} ` })).resolves.toEqual({
      ok: true,
      data: { changed: true },
    });

    await expect(getAdminOrder(order.number)).resolves.toMatchObject({ internalNote: note });
    const rows = await db.auditLog.findMany({ where: { entityId: order.id } });
    const events = await db.orderEvent.findMany({ where: { orderId: order.id } });
    expect(rows).toMatchObject([
      {
        actorId: admin.userId,
        ip,
        action: "order.note_change",
        before: { hasNote: false },
        after: { hasNote: true },
      },
    ]);
    expect(events).toMatchObject([{ type: "NOTE_CHANGED", actor: `admin:${admin.userId}` }]);
    expect(JSON.stringify([rows, events])).not.toContain("telefon");
    expect(revalidatePath).toHaveBeenCalledTimes(1);

    // The same text again changes nothing and leaves no trace.
    await expect(saveOrderNote({ orderId: order.id, note })).resolves.toEqual({
      ok: true,
      data: { changed: false },
    });
    await expect(db.auditLog.count({ where: { entityId: order.id } })).resolves.toBe(1);
  });

  it("keeps the old note when the audit row cannot be written", async () => {
    const order = await createOrder({ internalNote: "stara" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(audit, "recordAudit").mockRejectedValueOnce(new Error("audit failed"));
    await expect(saveOrderNote({ orderId: order.id, note: "nowa" })).resolves.toEqual({
      ok: false,
      error: "server_error",
    });
    await expect(getAdminOrder(order.number)).resolves.toMatchObject({
      internalNote: "stara",
      events: [],
    });
  });

  it("refuses a customer, an unknown order and a note that is too long", async () => {
    const order = await createOrder();
    await expect(saveOrderNote({ orderId: "missing", note: "x" })).resolves.toEqual({
      ok: false,
      error: "not_found",
    });
    await expect(saveOrderNote({ orderId: order.id, note: "x".repeat(2001) })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    actAs(customer.cookie);
    await expect(saveOrderNote({ orderId: order.id, note: "x" })).resolves.toEqual({
      ok: false,
      error: "unauthorized",
    });
    await expect(getAdminOrder(order.number)).resolves.toMatchObject({ internalNote: "" });
  });

  it("disappears with the customer's data", async () => {
    const order = await createOrder({ internalNote: "Pan Marek, tel. 600100200" });
    await db.$transaction((tx) =>
      anonymizeOrder(tx, { id: order.id, wantsInvoice: false, userId: null }, new Date()),
    );
    await expect(getAdminOrder(order.number)).resolves.toMatchObject({
      customer: null,
      internalNote: "",
    });
  });
});

describe("POST /api/admin/orders/export", () => {
  const post = (
    body: unknown,
    { cookie = admin.cookie, site = "same-origin" }: { cookie?: string; site?: string } = {},
  ) => {
    const headers = new Headers(requestHeaders({ ip, cookie }));
    headers.set("sec-fetch-site", site);
    return exportPost(
      new Request("http://localhost:3000/api/admin/orders/export", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
    );
  };
  const exports = () =>
    db.auditLog.findMany({ where: { actorId: admin.userId, action: "order.export" } });

  it("downloads the orders of one tab and records it", async () => {
    const paid = await createOrder({ status: "SHIPPED", customerName: "=1+1" });
    const other = await createOrder({ status: "NEW" });
    const before = (await exports()).length;

    const response = await post({ status: "SHIPPED" });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const text = new TextDecoder().decode(bytes);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="zamowienia-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    // The byte order mark, without which Excel breaks Polish letters.
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(text).toContain(paid.email);
    expect(text).toContain(";'=1+1;");
    expect(text).not.toContain(other.email);
    expect(text).not.toContain("600100200");

    const rows = await exports();
    expect(rows).toHaveLength(before + 1);
    expect(rows.at(-1)).toMatchObject({
      ip,
      after: { status: "SHIPPED", rows: text.trimEnd().split("\r\n").length - 1 },
    });
    expect(JSON.stringify(rows)).not.toContain(domain);
  });

  it("refuses a visitor, a customer, another site and bad input without a trace", async () => {
    const before = (await exports()).length;
    await expect(post({}, { cookie: "" })).resolves.toMatchObject({ status: 401 });
    await expect(post({}, { cookie: customer.cookie })).resolves.toMatchObject({ status: 401 });
    await expect(post({}, { site: "cross-site" })).resolves.toMatchObject({ status: 403 });
    await expect(post({ status: "OTHER" })).resolves.toMatchObject({ status: 400 });
    expect(await exports()).toHaveLength(before);
  });

  it("gives no file when the audit row cannot be written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(audit, "recordAudit").mockRejectedValueOnce(new Error("audit failed"));
    const response = await post({});
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "server_error" });
  });

  it("stops at its own rate limit", async () => {
    await db.rateLimit.create({
      data: {
        key: `admin:order-export:user:${hmacSha256(admin.userId)}`,
        count: 20,
        resetAt: new Date(Date.now() + 60_000),
      },
    });
    await expect(post({})).resolves.toMatchObject({ status: 429 });
  });
});
