import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: vi.fn(),
  refresh: vi.fn(),
  updateTag: vi.fn(),
}));

import { POST as exportCustomer } from "@/app/api/admin/customers/export/route";
import type { Prisma } from "@/generated/prisma/client";
import {
  ConsentType,
  OrderStatus,
  ReturnStatus,
  ReturnType as ReturnKind,
} from "@/generated/prisma/enums";
import {
  deleteCustomer,
  resendConfirmationLink,
  searchCustomers,
} from "@/lib/admin/customer-actions";
import { getAdminCustomer, listAdminCustomers } from "@/lib/admin/customers";
import { getAdminOrder } from "@/lib/admin/order-details";
import { authEmails } from "@/lib/auth/emails";
import * as passwordCheck from "@/lib/auth/password-check";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { adminAccounts } from "./helpers/admin";
import {
  captureAuthEmails,
  removeUsers,
  requestHeaders,
  signUp,
  totpFromUri,
} from "./helpers/auth";
import { createPaidOrder, removeOrders } from "./helpers/orders";

// Stage 12c: customers with an account and guests in the panel.

const domain = "admin-customers.example.com";
const ip = "203.0.113.85";

type Admin = Awaited<ReturnType<ReturnType<typeof adminAccounts>["signedInAdmin"]>>;
type Customer = Awaited<ReturnType<ReturnType<typeof adminAccounts>["signedInCustomer"]>>;

let mails: ReturnType<typeof captureAuthEmails>;
let admin: Admin;
let otherAdmin: Admin;
let adminWithout2fa: Admin;
let customer: Customer;
let deleted: string[];
let pseudonyms: string[] = [];
let counter = 0;

const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => mails);
const newGuest = () => `gosc_${++counter}.${Date.now()}@${domain}`;
const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const refused = (error: string) => ({ ok: false, error });
const confirmation = () => ({ password: admin.password, code: totpFromUri(admin.totpUri) });

function orderOf(email: string, data: Partial<Prisma.OrderUncheckedCreateInput> = {}) {
  const pseudonym = emailHmac(email);
  pseudonyms.push(pseudonym);
  return createPaidOrder(
    { emailHmac: pseudonym, domain },
    { email, status: OrderStatus.DELIVERED, ...data },
  );
}

const consentOf = (email: string, data: Partial<Prisma.ConsentUncheckedCreateInput> = {}) =>
  db.consent.create({
    data: {
      type: ConsentType.NEWSLETTER,
      granted: true,
      documentVersion: "test",
      source: "checkout",
      emailHmac: emailHmac(email),
      ...data,
    },
  });

async function cleanOrders() {
  for (const pseudonym of new Set(pseudonyms)) {
    await db.consent.deleteMany({ where: { emailHmac: pseudonym } });
    await removeOrders(pseudonym);
  }
  pseudonyms = [];
}

const auditOf = (action: string) =>
  db.auditLog.findMany({
    where: { actorId: admin.userId, action },
    orderBy: { createdAt: "desc" },
  });

function requestExport(body: unknown, headers: Record<string, string> = {}) {
  const all = new Headers(request.headers);
  all.set("sec-fetch-site", "same-origin");
  for (const [name, value] of Object.entries(headers)) all.set(name, value);
  return exportCustomer(
    new Request("http://localhost:3000/api/admin/customers/export", {
      method: "POST",
      headers: all,
      body: JSON.stringify(body),
    }),
  );
}

function mockEmails() {
  mails = captureAuthEmails();
  deleted = [];
  vi.spyOn(authEmails, "accountDeleted").mockImplementation(async (to) => {
    deleted.push(`account:${to}`);
  });
  vi.spyOn(authEmails, "customerDataDeleted").mockImplementation(async (to) => {
    deleted.push(`guest:${to}`);
  });
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
}

beforeAll(async () => {
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  await removeUsers(`@${domain}`);
  mockEmails();
  admin = await signedInAdmin({ twoFactor: true });
  otherAdmin = await signedInAdmin({ twoFactor: true });
  adminWithout2fa = await signedInAdmin({ twoFactor: false });
});

beforeEach(async () => {
  vi.restoreAllMocks();
  mockEmails();
  for (const start of ["auth:", "admin:"]) {
    await db.rateLimit.deleteMany({ where: { key: { startsWith: start } } });
  }
  customer = await signedInCustomer();
  actAs(admin.cookie);
});

afterAll(async () => {
  await cleanOrders();
  await db.auditLog.deleteMany({ where: { actorId: { in: [admin.userId, otherAdmin.userId] } } });
  await removeUsers(`@${domain}`);
});

describe("access", () => {
  it("is for an admin with 2FA only", async () => {
    const ref = { kind: "account", id: customer.userId };
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      expect(await searchCustomers({ phrase: domain })).toEqual(refused("unauthorized"));
      expect(await deleteCustomer({ customer: ref, confirmation: confirmation() })).toEqual(
        refused("unauthorized"),
      );
      expect((await requestExport(ref)).ok).toBe(false);
    }
    expect(await db.user.count({ where: { id: customer.userId } })).toBe(1);
  });

  it("refuses an export started from another page", async () => {
    const response = await requestExport(
      { kind: "account", id: customer.userId },
      { "sec-fetch-site": "cross-site" },
    );
    expect(response.status).toBe(403);
  });
});

describe("the list", () => {
  it("shows accounts and guests, and no admin", async () => {
    const guest = newGuest();
    await orderOf(guest);
    const newest = await orderOf(guest);
    await orderOf(customer.email, { userId: customer.userId });
    // Placed signed out, under the address of the account.
    await orderOf(customer.email);

    const { customers } = await listAdminCustomers({ page: 1, unconfirmed: false });
    expect(customers.find(({ email }) => email === guest)).toMatchObject({
      ref: { kind: "guest", orderNumber: newest.number },
      orders: 2,
    });
    expect(customers.filter(({ email }) => email === customer.email)).toMatchObject([
      { ref: { kind: "account", id: customer.userId }, confirmed: true, orders: 2 },
    ]);
    const { customers: rows } = await listAdminCustomers({ page: 99_999, unconfirmed: false });
    expect(rows.length).toBeGreaterThan(0);
    const answer = await searchCustomers({ phrase: admin.email });
    expect(answer).toEqual({ ok: true, data: { rows: [], hasMore: false } });
  });

  it("finds by a part of the name and of the e-mail, with wildcards as plain characters", async () => {
    const guest = newGuest();
    await orderOf(guest, { customerName: "Łucja Żółć" });
    const find = async (phrase: string) => {
      const answer = await searchCustomers({ phrase });
      if (!answer.ok) throw new Error(answer.error);
      return answer.data.rows.map(({ email }) => email);
    };
    expect(await find(`zolc ${guest.slice(0, 12)}`)).toEqual([guest]);
    expect(await find(guest.replace("gosc_", "gosc-"))).toEqual([]);
    expect(await find(guest.replace("_", "%"))).toEqual([]);
    expect(await searchCustomers({ phrase: "a" })).toEqual(refused("invalid_input"));
  });
});

describe("one customer", () => {
  it("has the orders and consents of the account, also those made signed out", async () => {
    const own = await orderOf(customer.email, { userId: customer.userId });
    const signedOut = await orderOf(customer.email);
    const stranger = await orderOf(newGuest());
    await consentOf(customer.email);

    const details = await getAdminCustomer({ kind: "account", id: customer.userId });
    expect(details?.orders.map(({ number }) => number)).toEqual([signedOut.number, own.number]);
    expect(details?.consents.map(({ type }) => type)).toContain(ConsentType.NEWSLETTER);
    // The order of a guest who has an account leads to the account.
    expect((await getAdminCustomer({ kind: "guest", orderNumber: signedOut.number }))?.ref).toEqual(
      { kind: "account", id: customer.userId },
    );
    expect((await getAdminOrder(stranger.number))?.customer?.hasPage).toBe(true);
  });

  it("does not give an unconfirmed account the orders of its address", async () => {
    const order = await orderOf(customer.email);
    await db.user.update({ where: { id: customer.userId }, data: { emailVerified: false } });

    expect((await getAdminCustomer({ kind: "account", id: customer.userId }))?.orders).toEqual([]);
    expect((await getAdminCustomer({ kind: "guest", orderNumber: order.number }))?.ref.kind).toBe(
      "guest",
    );
  });

  it("is never an admin", async () => {
    expect(await getAdminCustomer({ kind: "account", id: otherAdmin.userId })).toBeNull();
    const order = await orderOf(otherAdmin.email, { userId: otherAdmin.userId });
    expect(await getAdminCustomer({ kind: "guest", orderNumber: order.number })).toBeNull();
    expect((await getAdminOrder(order.number))?.customer?.hasPage).toBe(false);
  });
});

describe("an account nobody confirmed", () => {
  // What signUp() of the helpers does, without the link being used.
  async function unconfirmedAccount() {
    const email = newGuest();
    await signUp(email, "Unconfirmed-password-1");
    const { id } = await db.user.findUniqueOrThrow({ where: { email } });
    return { id, email };
  }
  const details = (id: string) => getAdminCustomer({ kind: "account", id });

  it("has a list of its own", async () => {
    const { email } = await unconfirmedAccount();
    const { customers, unconfirmedCount } = await listAdminCustomers({
      page: 1,
      unconfirmed: true,
    });
    expect(customers.map((row) => row.email)).toContain(email);
    expect(customers.every((row) => !row.confirmed)).toBe(true);
    expect(unconfirmedCount).toBeGreaterThanOrEqual(1);
  });

  it("remembers a refused link until one goes out", async () => {
    const { id, email } = await unconfirmedAccount();
    await expect(details(id)).resolves.toMatchObject({ confirmed: false, linkFailed: false });

    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    vi.mocked(authEmails.verifyEmail).mockRejectedValueOnce(new Error("refused"));
    await expect(resendConfirmationLink({ userId: id })).resolves.toEqual(refused("link_not_sent"));
    await expect(details(id)).resolves.toMatchObject({ linkFailed: true });

    await expect(resendConfirmationLink({ userId: id })).resolves.toMatchObject({ ok: true });
    await expect(details(id)).resolves.toMatchObject({ linkFailed: false });
    const link = mails.verify.at(-1);
    expect(link?.to).toBe(email);
    expect(link?.url).toContain(encodeURIComponent("/logowanie?zweryfikowano=1"));
    const log = await db.auditLog.findMany({ where: { entityId: id } });
    expect(log).toMatchObject([{ action: "customer.confirmation_link", entityType: "User" }]);
    expect(JSON.stringify(log)).not.toContain(email);

    // Three links an hour to one address, whoever asks for them.
    await resendConfirmationLink({ userId: id });
    await expect(resendConfirmationLink({ userId: id })).resolves.toEqual(
      refused("too_many_links"),
    );
  });

  it("notes a link refused at the sign-up", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(authEmails.verifyEmail).mockRejectedValueOnce(new Error("refused"));
    const email = newGuest();
    await signUp(email, "Unconfirmed-password-1").catch(() => undefined);
    vi.mocked(console.error).mockRestore();
    await expect(db.user.findUniqueOrThrow({ where: { email } })).resolves.toMatchObject({
      verificationEmailFailedAt: expect.any(Date),
    });
  });

  it("gets no link once confirmed, and an admin or a stranger never", async () => {
    await expect(resendConfirmationLink({ userId: customer.userId })).resolves.toEqual(
      refused("already_confirmed"),
    );
    await expect(resendConfirmationLink({ userId: admin.userId })).resolves.toEqual(
      refused("not_found"),
    );
    const { id } = await unconfirmedAccount();
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      await expect(resendConfirmationLink({ userId: id })).resolves.toEqual(
        refused("unauthorized"),
      );
    }
  });
});

describe("export", () => {
  it("holds the data of this customer alone, and leaves a trace without it", async () => {
    const own = await orderOf(customer.email, { userId: customer.userId });
    const guest = newGuest();
    const guestOrder = await orderOf(guest);
    await consentOf(guest);

    const response = await requestExport({ kind: "account", id: customer.userId });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).not.toContain("@");
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({
      profile: { email: customer.email },
      orders: [{ number: own.number }],
    });
    expect(text).not.toContain(guest);
    expect(text).not.toContain(emailHmac(customer.email));

    const ofGuest = await (
      await requestExport({ kind: "guest", orderNumber: guestOrder.number })
    ).json();
    expect(ofGuest).toMatchObject({
      orders: [{ number: guestOrder.number, email: guest }],
      consents: [{ type: "NEWSLETTER" }],
    });

    const log = await auditOf("customer.export");
    expect(log.map(({ entityId }) => entityId)).toEqual([
      String(guestOrder.number),
      customer.userId,
    ]);
    expect(JSON.stringify(log)).not.toContain("@");
  });

  it("refuses an admin, a made-up customer and a wrong request", async () => {
    expect((await requestExport({ kind: "account", id: otherAdmin.userId })).status).toBe(404);
    expect((await requestExport({ kind: "guest", orderNumber: 2_147_483_647 })).status).toBe(404);
    expect((await requestExport({ kind: "guest" })).status).toBe(400);
  });
});

describe("deletion", () => {
  it("removes an account and anonymises every order of it", async () => {
    const own = await orderOf(customer.email, { userId: customer.userId });
    const signedOut = await orderOf(customer.email, {
      wantsInvoice: true,
      invoiceData: { companyName: "Firma", nip: "5261040828" },
    });

    expect(
      await deleteCustomer({
        customer: { kind: "account", id: customer.userId },
        confirmation: confirmation(),
      }),
    ).toEqual({ ok: true, data: { notified: true } });

    expect(await db.user.count({ where: { id: customer.userId } })).toBe(0);
    expect(deleted).toEqual([`account:${customer.email}`]);
    const orders = await db.order.findMany({ where: { id: { in: [own.id, signedOut.id] } } });
    for (const order of orders) {
      expect(order).toMatchObject({ userId: null, customerName: "", phone: "" });
      expect(order.email).toMatch(/\.invalid$/);
    }
    expect(orders.find(({ id }) => id === signedOut.id)?.invoiceData).toMatchObject({
      nip: "5261040828",
    });
    const [entry] = await auditOf("customer.delete");
    expect(entry).toMatchObject({
      entityType: "User",
      entityId: customer.userId,
      after: { orders: 2 },
    });
    expect(JSON.stringify(entry)).not.toContain("@");
  });

  it("anonymises every order of a guest and withdraws the newsletter", async () => {
    const guest = newGuest();
    const first = await orderOf(guest);
    const second = await orderOf(guest);
    const stranger = await orderOf(newGuest());
    await consentOf(guest);

    expect(
      await deleteCustomer({
        customer: { kind: "guest", orderNumber: first.number },
        confirmation: confirmation(),
      }),
    ).toEqual({ ok: true, data: { notified: true } });

    expect(deleted).toEqual([`guest:${guest}`]);
    expect(
      await db.order.count({
        where: { id: { in: [first.id, second.id] }, anonymizedAt: { not: null } },
      }),
    ).toBe(2);
    expect((await db.order.findUniqueOrThrow({ where: { id: stranger.id } })).anonymizedAt).toBe(
      null,
    );
    const consents = await db.consent.findMany({
      where: { emailHmac: emailHmac(guest) },
      orderBy: { createdAt: "asc" },
    });
    expect(consents.map(({ granted }) => granted)).toEqual([true, false]);
    expect(await getAdminCustomer({ kind: "guest", orderNumber: first.number })).toBeNull();
  });

  it("waits for open orders and returns, whoever placed them", async () => {
    const guest = newGuest();
    const order = await orderOf(guest, { status: OrderStatus.PAID });
    const remove = async () => {
      await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
      return deleteCustomer({
        customer: { kind: "guest", orderNumber: order.number },
        confirmation: confirmation(),
      });
    };
    expect(await remove()).toEqual(refused("active_orders"));

    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.DELIVERED } });
    const request = await db.returnRequest.create({
      data: { orderId: order.id, type: ReturnKind.COMPLAINT, items: [] },
    });
    expect(await remove()).toEqual(refused("open_returns"));
    await db.returnRequest.update({
      where: { id: request.id },
      data: { status: ReturnStatus.REJECTED },
    });

    // An order placed signed out holds back the account too.
    const signedOut = await orderOf(customer.email, { status: OrderStatus.IN_PROGRESS });
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
    expect(
      await deleteCustomer({
        customer: { kind: "account", id: customer.userId },
        confirmation: confirmation(),
      }),
    ).toEqual(refused("active_orders"));
    expect((await db.order.findUniqueOrThrow({ where: { id: signedOut.id } })).email).toBe(
      customer.email,
    );
    expect(deleted).toEqual([]);
  });

  it("needs the password and the code", async () => {
    const ref = { kind: "account", id: customer.userId };
    expect(
      await deleteCustomer({
        customer: ref,
        confirmation: { ...confirmation(), password: "Wrong-password-long-1" },
      }),
    ).toEqual(refused("not_confirmed"));
    expect(
      await deleteCustomer({
        customer: ref,
        confirmation: { password: admin.password, code: "000000" },
      }),
    ).toEqual(refused("not_confirmed"));
    expect(await deleteCustomer({ customer: ref })).toEqual(refused("invalid_input"));
    expect(await db.user.count({ where: { id: customer.userId } })).toBe(1);
  });

  it("never touches an admin", async () => {
    const order = await orderOf(otherAdmin.email, { userId: otherAdmin.userId });
    for (const ref of [
      { kind: "account", id: otherAdmin.userId },
      { kind: "guest", orderNumber: order.number },
    ]) {
      await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
      expect(await deleteCustomer({ customer: ref, confirmation: confirmation() })).toEqual(
        refused("not_found"),
      );
    }
    expect(await db.user.count({ where: { id: otherAdmin.userId } })).toBe(1);
  });

  it("refuses a guest who has an account since the page was opened", async () => {
    const order = await orderOf(customer.email);
    expect(
      await deleteCustomer({
        customer: { kind: "guest", orderNumber: order.number },
        confirmation: confirmation(),
      }),
    ).toEqual(refused("not_found"));
    expect(await db.user.count({ where: { id: customer.userId } })).toBe(1);
  });

  it("stays done when the e-mail cannot be sent, and says so", async () => {
    vi.spyOn(authEmails, "accountDeleted").mockRejectedValue(new Error("SMTP down"));
    expect(
      await deleteCustomer({
        customer: { kind: "account", id: customer.userId },
        confirmation: confirmation(),
      }),
    ).toEqual({ ok: true, data: { notified: false } });
    expect(await db.user.count({ where: { id: customer.userId } })).toBe(0);
  });
});
