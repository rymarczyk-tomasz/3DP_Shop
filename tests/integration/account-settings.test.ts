import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Server Actions read the request through next/headers. Each test acts as one browser: the
// headers carry that browser's real Better Auth session cookie.
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
  headers: async () => request.headers,
}));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: () => undefined,
  updateTag: () => undefined,
}));

import { GET as exportGet } from "@/app/api/konto/eksport/route";
import {
  ConsentType,
  OrderStatus,
  PaymentMethod,
  ProductAvailability,
  ProductStatus,
  ReturnStatus,
  ReturnType as ReturnKind,
  Role,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import { saveAddressAction, saveProfileAction, setNewsletterAction } from "@/lib/account/actions";
import {
  confirmAccountDeletionAction,
  requestAccountDeletionAction,
} from "@/lib/account/delete-actions";
import { auth } from "@/lib/auth";
import { authEmails } from "@/lib/auth/emails";
import * as passwordCheck from "@/lib/auth/password-check";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { createOrder } from "@/lib/orders/create-order";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { checkoutSchema } from "@/lib/validation/checkout";
import {
  captureAuthEmails,
  errorOf,
  nextIp,
  openLink,
  origin,
  removeUsers,
  requestHeaders,
  signIn,
  signUp,
} from "./helpers/auth";

const prefix = "settings-test";
const domain = "settings-test.example.com";
const password = "Correct-horse-battery-1";
const day = 24 * 60 * 60 * 1000;
let productId = "";
let counter = 0;
const nextEmail = (tag = "klient") => `${tag}.${++counter}.${Date.now()}@${domain}`;

let sent: ReturnType<typeof captureAuthEmails>;
const mail = {
  confirmChange: [] as { to: string; newEmail: string; url: string }[],
  changed: [] as { to: string; newEmail: string }[],
  deleteLink: [] as { to: string; url: string }[],
  deleted: [] as string[],
};

async function removeFixtures() {
  const orders = await db.order.findMany({
    where: {
      OR: [{ email: { endsWith: domain } }, { items: { some: { sku: "SETTINGS-TEST" } } }],
    },
    select: { id: true },
  });
  const orderIds = orders.map((order) => order.id);
  await db.notification.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.returnRequest.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.consent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.consent.deleteMany({ where: { source: "account-deleted" } });
  await db.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.order.deleteMany({ where: { id: { in: orderIds } } });
  await db.cart.deleteMany({
    where: { items: { some: { product: { slug: { startsWith: prefix } } } } },
  });
  await removeUsers(`@${domain}`);
  await db.priceHistory.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
}

// A verified customer signed in from one browser; `actAs` makes the actions run as it.
async function customer(tag?: string) {
  const email = nextEmail(tag);
  await signUp(email, password);
  const link = sent.verify.find((item) => item.to === email);
  if (!link) throw new Error("No verification e-mail");
  await openLink(link.url);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const { cookie } = await signIn(email, password);
  return { email, id: user.id, cookie };
}

function actAs(cookie: string | null) {
  request.headers = requestHeaders(cookie ? { cookie } : {});
}

async function order(userId: string, email: string, status: OrderStatus, wantsInvoice = false) {
  const cart = await db.cart.create({
    data: {
      expiresAt: new Date(Date.now() + day),
      items: { create: [{ productId, quantity: 1 }] },
    },
  });
  const result = await createOrder({
    data: checkoutSchema.parse({
      contact: { name: "Jan Testowy", email, phone: "600100200" },
      shipping: {
        carrier: ShippingCarrier.DPD,
        address: { street: "Tajna 7", postalCode: "30-001", city: "Kraków" },
      },
      payment: { method: PaymentMethod.BANK_TRANSFER },
      invoice: wantsInvoice
        ? {
            wantsInvoice: true,
            nip: "5261040828",
            companyName: "Firma Testowa",
            address: { street: "Firmowa 2", postalCode: "30-001", city: "Kraków" },
          }
        : { wantsInvoice: false },
      consents: { terms: true, privacy: true, newsletter: true },
    }),
    cartId: cart.id,
    userId,
  });
  if (!result.ok) throw new Error(result.error);
  await db.order.update({ where: { id: result.order.id }, data: { status, paidAt: new Date() } });
  return result.order;
}

// Asks for the deletion link and returns its token.
async function deletionToken(email: string): Promise<string> {
  mail.deleteLink.length = 0;
  expect(await requestAccountDeletionAction(password)).toEqual({ ok: true });
  const link = mail.deleteLink.find((item) => item.to === email);
  if (!link) throw new Error("No deletion e-mail");
  return new URL(link.url).searchParams.get("token") ?? "";
}

beforeAll(async () => {
  await removeFixtures();
  await db.shippingMethod.upsert({
    where: { carrier: ShippingCarrier.DPD },
    update: {},
    create: { carrier: ShippingCarrier.DPD, name: "DPD", priceGross: 1999 },
  });
  const category = await db.category.create({ data: { slug: prefix, name: "Settings test" } });
  const product = await db.product.create({
    data: {
      slug: `${prefix}-ready`,
      sku: "SETTINGS-TEST",
      name: "Settings test uchwyt",
      description: "Settings test",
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
  vi.restoreAllMocks();
  sent = captureAuthEmails();
  for (const list of Object.values(mail)) list.length = 0;
  vi.spyOn(authEmails, "confirmEmailChange").mockImplementation(async (to, newEmail, url) => {
    mail.confirmChange.push({ to, newEmail, url });
  });
  vi.spyOn(authEmails, "emailChanged").mockImplementation(async (to, newEmail) => {
    mail.changed.push({ to, newEmail });
  });
  vi.spyOn(authEmails, "deleteAccountLink").mockImplementation(async (to, url) => {
    mail.deleteLink.push({ to, url });
  });
  vi.spyOn(authEmails, "accountDeleted").mockImplementation(async (to) => {
    mail.deleted.push(to);
  });
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  actAs(null);
  for (const start of ["auth:", "account:", "checkout:"]) {
    await db.rateLimit.deleteMany({ where: { key: { startsWith: start } } });
  }
});

afterAll(removeFixtures);

describe("account deletion", () => {
  it("anonymises orders, keeps consents by pseudonym and removes the account", async () => {
    const { email, id, cookie } = await customer();
    actAs(cookie);
    await saveAddressAction(null, {
      label: "Dom",
      name: "Jan Testowy",
      phone: "",
      address: { street: "Tajna 7", postalCode: "30-001", city: "Kraków" },
    });
    const plain = await order(id, email, OrderStatus.DELIVERED);
    const invoiced = await order(id, email, OrderStatus.DELIVERED, true);
    await db.returnRequest.create({
      data: {
        orderId: plain.id,
        type: ReturnKind.COMPLAINT,
        status: ReturnStatus.REJECTED,
        items: [],
        reason: "Jan Testowy, Tajna 7: pękł magnes",
      },
    });

    const token = await deletionToken(email);
    // Opening the link deletes nothing; a wrong token neither.
    expect(await confirmAccountDeletionAction(`${token.slice(0, -1)}x`)).toEqual({
      ok: false,
      error: "invalid_token",
    });
    expect(await db.user.count({ where: { id } })).toBe(1);

    expect(await confirmAccountDeletionAction(token)).toEqual({ ok: true });
    expect(mail.deleted).toEqual([email]);

    expect(await db.user.count({ where: { id } })).toBe(0);
    expect(await db.session.count({ where: { userId: id } })).toBe(0);
    expect(await db.account.count({ where: { userId: id } })).toBe(0);
    expect(await db.address.count({ where: { userId: id } })).toBe(0);
    expect(await db.verification.count({ where: { value: id } })).toBe(0);

    const orders = await db.order.findMany({
      where: { id: { in: [plain.id, invoiced.id] } },
      include: { returns: true, events: true, items: true },
    });
    for (const stored of orders) {
      expect(stored).toMatchObject({
        userId: null,
        email: `deleted-${stored.id}@anonymized.invalid`,
        customerName: "",
        phone: "",
        shippingAddress: null,
        accessTokenEncrypted: null,
        // Kept on purpose: per-customer discount limits and consent attribution.
        emailHmac: emailHmac(email),
      });
      expect(stored.anonymizedAt).not.toBeNull();
      expect(stored.accessTokenExpiresAt.getTime()).toBeLessThanOrEqual(Date.now());
      expect(stored.items).toHaveLength(1);
      expect(stored.events.every((event) => !event.actor?.includes(id))).toBe(true);
    }
    // The invoice order keeps its accounting data; the other one loses it.
    expect(orders.find((stored) => stored.id === invoiced.id)?.invoiceData).toMatchObject({
      nip: "5261040828",
    });
    expect(orders.find((stored) => stored.id === plain.id)?.invoiceData).toBeNull();
    // The closed return keeps its type, status and date, without the customer's words.
    expect(orders.find((stored) => stored.id === plain.id)?.returns[0]).toMatchObject({
      status: ReturnStatus.REJECTED,
      reason: null,
    });

    // Consents survive without the user id or any plain personal data.
    const consents = await db.consent.findMany({ where: { emailHmac: emailHmac(email) } });
    const kinds = consents.map((consent) => `${consent.type}:${consent.granted}:${consent.source}`);
    expect(kinds).toEqual(
      expect.arrayContaining([
        "TERMS:true:sign-up",
        "PRIVACY:true:sign-up",
        "TERMS:true:checkout",
        "NEWSLETTER:true:checkout",
        "NEWSLETTER:false:account-deleted",
      ]),
    );
    for (const consent of consents) {
      expect(consent.userId).toBeNull();
      const text = JSON.stringify(consent);
      expect(text).not.toContain(email);
      expect(text).not.toContain("Jan Testowy");
      expect(text).not.toContain("600100200");
    }
    expect(await db.consent.count({ where: { userId: id } })).toBe(0);
    expect(
      consents.some((consent) => consent.type === ConsentType.NEWSLETTER && !consent.granted),
    ).toBe(true);
  });

  it("locks out every other session the moment the account is gone", async () => {
    const { email, id, cookie } = await customer();
    const other = await signIn(email, password, { userAgent: "Mozilla/5.0 (iPhone)" });

    actAs(cookie);
    expect(await confirmAccountDeletionAction(await deletionToken(email))).toEqual({ ok: true });

    // The second browser still holds its cookie, but no account action runs for it.
    actAs(other.cookie);
    const unauthorized = { ok: false, error: "unauthorized" };
    expect(await saveProfileAction({ name: "Ktoś Inny", phone: "" })).toEqual(unauthorized);
    expect(await setNewsletterAction(true)).toEqual(unauthorized);
    expect(await requestAccountDeletionAction(password)).toEqual(unauthorized);
    expect(
      (await exportGet(new Request(`${origin}/api/konto/eksport`, { headers: request.headers })))
        .status,
    ).toBe(401);
    expect(
      await auth.api.getSession({ headers: requestHeaders({ cookie: other.cookie }) }),
    ).toBeNull();
    expect(await db.user.count({ where: { id } })).toBe(0);
  });

  it("refuses while an order is in progress or a return is open, also at confirmation", async () => {
    const { email, id, cookie } = await customer();
    actAs(cookie);
    const active = await order(id, email, OrderStatus.PAID);
    expect(await requestAccountDeletionAction(password)).toEqual({
      ok: false,
      error: "active_orders",
    });
    expect(mail.deleteLink).toHaveLength(0);

    await db.order.update({ where: { id: active.id }, data: { status: OrderStatus.DELIVERED } });
    const token = await deletionToken(email);
    // Something changed within the hour: a return was opened.
    const opened = await db.returnRequest.create({
      data: { orderId: active.id, type: ReturnKind.WITHDRAWAL, items: [] },
    });
    expect(await confirmAccountDeletionAction(token)).toEqual({ ok: false, error: "open_returns" });
    // Nothing changed, the token included: it works once the return is closed.
    expect(await db.order.findUniqueOrThrow({ where: { id: active.id } })).toMatchObject({
      userId: id,
      email,
      anonymizedAt: null,
    });
    await db.returnRequest.update({
      where: { id: opened.id },
      data: { status: ReturnStatus.REFUNDED },
    });
    expect(await confirmAccountDeletionAction(token)).toEqual({ ok: true });
  });

  it("needs the password, a fresh single-use token and the token's own account", async () => {
    const first = await customer("first");
    const second = await customer("second");

    actAs(first.cookie);
    expect(await requestAccountDeletionAction("Wrong-password-123")).toEqual({
      ok: false,
      error: "wrong_password",
    });
    const token = await deletionToken(first.email);

    // Another signed-in customer cannot use it.
    actAs(second.cookie);
    expect(await confirmAccountDeletionAction(token)).toEqual({
      ok: false,
      error: "invalid_token",
    });
    // Without a session nothing happens either.
    actAs(null);
    expect(await confirmAccountDeletionAction(token)).toEqual({ ok: false, error: "unauthorized" });

    // The stored value is an HMAC, never the token or the e-mail pseudonym.
    const row = await db.verification.findFirstOrThrow({ where: { value: first.id } });
    expect(row.identifier).not.toContain(token);
    expect(row.identifier).not.toContain(emailHmac(first.email));

    // Expired: refused and nothing deleted.
    await db.verification.update({
      where: { id: row.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    actAs(first.cookie);
    expect(await confirmAccountDeletionAction(token)).toEqual({
      ok: false,
      error: "invalid_token",
    });
    expect(await db.user.count({ where: { id: first.id } })).toBe(1);

    // A new request replaces the old token.
    const fresh = await deletionToken(first.email);
    expect(await confirmAccountDeletionAction(fresh)).toEqual({ ok: true });
    expect(await confirmAccountDeletionAction(fresh)).toEqual({ ok: false, error: "unauthorized" });
    expect(await db.user.count({ where: { id: second.id } })).toBe(1);
  });

  it("never deletes an admin and limits the requests per account", async () => {
    const { email, id, cookie } = await customer("admin");
    await db.user.update({ where: { id }, data: { role: Role.ADMIN } });
    actAs(cookie);
    expect(await requestAccountDeletionAction(password)).toEqual({ ok: false, error: "admin" });
    await db.user.update({ where: { id }, data: { role: Role.CUSTOMER } });

    for (let attempt = 0; attempt < 2; attempt++) await requestAccountDeletionAction(password);
    expect(await requestAccountDeletionAction(password)).toEqual({
      ok: false,
      error: "rate_limited",
    });
    expect(mail.deleteLink.every((item) => item.to === email)).toBe(true);
  });

  it("keeps Better Auth's own delete endpoints closed", async () => {
    for (const [method, path] of [
      ["POST", "/delete-user"],
      ["GET", "/delete-user/callback?token=x"],
    ] as const) {
      const response = await auth.handler(
        new Request(`${origin}/api/auth${path}`, {
          method,
          headers: requestHeaders(),
          ...(method === "POST" ? { body: "{}" } : {}),
        }),
      );
      expect(response.status).toBe(404);
    }
  });
});

describe("e-mail change", () => {
  async function changeEmail(cookie: string, body: Record<string, unknown>, ip = nextIp()) {
    return auth.handler(
      new Request(`${origin}/api/auth/change-email`, {
        method: "POST",
        headers: new Headers([
          ...requestHeaders({ cookie, ip }).entries(),
          ["content-type", "application/json"],
        ]),
        body: JSON.stringify(body),
      }),
    );
  }

  it("asks the old address first, then the new one, and signs out everywhere else", async () => {
    const { email, id, cookie } = await customer();
    const other = await signIn(email, password, { userAgent: "Mozilla/5.0 (iPhone)" });
    const newEmail = nextEmail("nowy");

    expect((await changeEmail(cookie, { newEmail })).status).toBe(400);
    expect(
      (await changeEmail(cookie, { newEmail, currentPassword: "Wrong-password-123" })).status,
    ).toBe(400);
    expect(mail.confirmChange).toHaveLength(0);

    expect((await changeEmail(cookie, { newEmail, currentPassword: password })).status).toBe(200);
    expect(mail.confirmChange).toEqual([expect.objectContaining({ to: email, newEmail })]);
    // Nothing changes before both links are opened.
    expect((await db.user.findUniqueOrThrow({ where: { id } })).email).toBe(email);

    sent.verify.length = 0;
    await openLink(mail.confirmChange[0]!.url, cookie);
    const toNew = sent.verify.find((item) => item.to === newEmail);
    expect(toNew).toBeDefined();
    expect((await db.user.findUniqueOrThrow({ where: { id } })).email).toBe(email);

    await openLink(toNew!.url, cookie);
    expect(await db.user.findUniqueOrThrow({ where: { id } })).toMatchObject({
      email: newEmail,
      emailVerified: true,
    });
    expect(mail.changed).toEqual([{ to: email, newEmail }]);
    // The other browser is signed out; the one that confirmed stays in.
    expect(
      await auth.api.getSession({ headers: requestHeaders({ cookie: other.cookie }) }),
    ).toBeNull();
    expect(await db.session.count({ where: { userId: id } })).toBe(1);
    // The old password works with the new address.
    expect((await signIn(newEmail, password)).cookie).not.toBe("");
  });

  it("answers a taken address like a free one and sends nothing", async () => {
    const taken = await customer("zajety");
    const { cookie } = await customer();
    const response = await changeEmail(cookie, {
      newEmail: taken.email,
      currentPassword: password,
    });
    expect(response.status).toBe(200);
    expect(mail.confirmChange).toHaveLength(0);
  });

  it("is closed for an admin and limited per new address", async () => {
    const { id, cookie } = await customer("admin");
    await db.user.update({ where: { id }, data: { role: Role.ADMIN } });
    const refused = await changeEmail(cookie, { newEmail: nextEmail(), currentPassword: password });
    expect(refused.status).toBe(403);
    await db.user.update({ where: { id }, data: { role: Role.CUSTOMER } });

    const target = nextEmail("limit");
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      statuses.push(
        (await changeEmail(cookie, { newEmail: target, currentPassword: password })).status,
      );
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});

describe("settings", () => {
  it("records every newsletter change as a consent with the e-mail pseudonym", async () => {
    const { email, id, cookie } = await customer();
    actAs(cookie);
    expect(await setNewsletterAction(true)).toEqual({ ok: true });
    expect(await setNewsletterAction(false)).toEqual({ ok: true });
    expect(await setNewsletterAction("yes")).toEqual({ ok: false, error: "invalid_input" });

    expect((await db.user.findUniqueOrThrow({ where: { id } })).marketingConsent).toBe(false);
    const rows = await db.consent.findMany({
      where: { userId: id, type: ConsentType.NEWSLETTER },
      orderBy: { createdAt: "asc" },
    });
    expect(rows.map((row) => row.granted)).toEqual([true, false]);
    expect(
      rows.every((row) => row.source === "account" && row.emailHmac === emailHmac(email)),
    ).toBe(true);
  });

  it("exports the customer's own data without secrets", async () => {
    const { email, id, cookie } = await customer();
    const stranger = await customer("obcy");
    await order(stranger.id, stranger.email, OrderStatus.DELIVERED);
    const own = await order(id, email, OrderStatus.DELIVERED);

    actAs(cookie);
    const response = await exportGet(
      new Request(`${origin}/api/konto/eksport`, { headers: request.headers }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename=".+\.json"$/,
    );
    const text = await response.text();
    const data = JSON.parse(text) as { profile: { email: string }; orders: { number: number }[] };
    expect(data.profile.email).toBe(email);
    expect(data.orders.map((item) => item.number)).toEqual([own.number]);

    const account = await db.account.findFirstOrThrow({ where: { userId: id } });
    const session = await db.session.findFirstOrThrow({ where: { userId: id } });
    for (const secret of [
      account.password!,
      session.token,
      own.accessToken,
      emailHmac(email),
      stranger.email,
    ]) {
      expect(text).not.toContain(secret);
    }

    actAs(null);
    expect(
      (await exportGet(new Request(`${origin}/api/konto/eksport`, { headers: request.headers })))
        .status,
    ).toBe(401);
  });

  it("changes the password only with the current one and ends other sessions", async () => {
    const { email, cookie } = await customer();
    const other = await signIn(email, password, { userAgent: "Mozilla/5.0 (iPhone)" });
    await expect(
      errorOf(
        auth.api.changePassword({
          body: { currentPassword: "Wrong-password-123", newPassword: "Another-long-password-2" },
          headers: requestHeaders({ cookie }),
        }),
      ),
    ).resolves.toMatchObject({ status: 400 });
    await auth.api.changePassword({
      body: { currentPassword: password, newPassword: "Another-long-password-2" },
      headers: requestHeaders({ cookie }),
    });
    expect(
      await auth.api.getSession({ headers: requestHeaders({ cookie: other.cookie }) }),
    ).toBeNull();
  });
});

describe("mailer", () => {
  it("never sends to the placeholder address of an anonymised order", async () => {
    await expect(
      mailer.send({
        to: `deleted-${randomUUID()}@anonymized.invalid`,
        subject: "x",
        html: "x",
        text: "x",
      }),
    ).rejects.toMatchObject({ name: "UndeliverableAddressError" });
  });
});
