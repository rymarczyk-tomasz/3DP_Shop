import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  ...cache,
  revalidatePath: vi.fn(),
  // The cached readers of the shop, without the cache of a running Next.js.
  unstable_cache: (read: unknown) => read,
}));

import { LegalDocumentKind, PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import { getLegalForm } from "@/lib/admin/legal-documents";
import { getBankAccount, getSettingsForm } from "@/lib/admin/settings";
import {
  confirmAdminEmail,
  publishLegal,
  requestAdminEmail,
  updateBankAccount,
  updateLegalDraft,
  updateSettings,
} from "@/lib/admin/settings-actions";
import { auth } from "@/lib/auth";
import { confirmAdminEmailChange } from "@/lib/auth/admin-email-change";
import * as passwordCheck from "@/lib/auth/password-check";
import { getSession } from "@/lib/auth/session";
import { createCartToken, hashCartToken } from "@/lib/cart/cart-cookie";
import { loadCheckoutView } from "@/lib/checkout/checkout-view";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { currentLegalVersions, fetchLegalDocument } from "@/lib/legal/store";
import { templateVersion } from "@/lib/legal/documents";
import { createOrder } from "@/lib/orders/create-order";
import { bankTransferDetailsKey } from "@/lib/payments/bank-transfer";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { fetchShopDetails, notificationRecipients } from "@/lib/settings/shop-details-store";
import type { RichText } from "@/lib/types/rich-text";
import { warsawDayKey } from "@/lib/warsaw-day";
import { checkoutSchema } from "@/lib/validation/checkout";
import type { SettingsFormInput } from "@/lib/validation/settings-form";
import { emptyCompany, producerInput, richText, settingsInput } from "../helpers/settings-form";
import { adminAccounts } from "./helpers/admin";
import {
  captureAuthEmails,
  openLink,
  removeUsers,
  requestHeaders,
  signIn,
  signUp,
  totpFromUri,
} from "./helpers/auth";
import { removeOrders } from "./helpers/orders";

// Stage 12b-2. The settings belong to the whole test database, so they are put back at the end.

const prefix = "admin-settings-test";
const domain = "admin-settings.example.com";
const email = `klient@${domain}`;
const ip = "203.0.113.84";
const account = {
  recipient: "Firma Testowa",
  accountNumber: "83 1010 1023 0000 2613 9510 0000",
  bankName: "",
};

type Admin = { userId: string; email: string; cookie: string; password: string; totpUri: string };

let authMails: ReturnType<typeof captureAuthEmails>;
let mails: MailMessage[];
let admin: Admin;
let otherAdmin: Admin;
let adminWithout2fa: { cookie: string };
let customer: { cookie: string };
let productId: string;
let restore: () => Promise<void>;
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => authMails);

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const refused = (error: string) => ({ ok: false, error });

// A code works once, so every test starts without the used ones.
const confirmation = (who = admin) => ({
  password: who.password,
  code: totpFromUri(who.totpUri),
});

async function removeFixtures() {
  const hmac = emailHmac(email);
  await db.consent.deleteMany({ where: { emailHmac: hmac } });
  await removeOrders(hmac);
  const inTest = { slug: { startsWith: prefix } };
  await db.cart.deleteMany({ where: { items: { some: { product: inTest } } } });
  await db.priceHistory.deleteMany({ where: { product: inTest } });
  await db.product.deleteMany({ where: inTest });
  await db.category.deleteMany({ where: inTest });
}

beforeAll(async () => {
  const settings = await db.storeSetting.findMany();
  const methods = await db.shippingMethod.findMany();
  restore = async () => {
    await db.$transaction([
      db.storeSetting.deleteMany(),
      db.storeSetting.createMany({
        data: settings.map(({ key, value }) => ({ key, value: value as object })),
      }),
      db.shippingMethod.deleteMany(),
      db.shippingMethod.createMany({ data: methods }),
      db.legalDocumentVersion.deleteMany(),
    ]);
  };
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  await removeUsers(`@${domain}`);
  await removeFixtures();
  await db.legalDocumentVersion.deleteMany();
  await db.shippingMethod.upsert({
    where: { carrier: ShippingCarrier.INPOST_LOCKER },
    update: { active: true },
    create: { carrier: ShippingCarrier.INPOST_LOCKER, name: "InPost", priceGross: 1599 },
  });

  const category = await db.category.create({ data: { slug: prefix, name: "Test" } });
  const publishedAt = new Date(Date.now() - 86_400_000);
  const product = await db.product.create({
    data: {
      slug: prefix,
      sku: prefix,
      name: "Uchwyt",
      description: "Opis.",
      priceGross: 5000,
      categoryId: category.id,
      status: "ACTIVE",
      publishedAt,
    },
  });
  productId = product.id;
  await rebuildPriceTimeline(productId, publishedAt);
});

afterAll(async () => {
  await restore();
  await removeFixtures();
  await db.auditLog.deleteMany({ where: { action: { contains: "." }, ip } });
  await db.verification.deleteMany({ where: { value: { contains: `@${domain}` } } });
  await removeUsers(`@${domain}`);
});

beforeEach(async () => {
  vi.restoreAllMocks();
  authMails = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (mail) => {
    mails.push(mail);
  });
  await db.rateLimit.deleteMany({
    where: { OR: [{ key: { startsWith: "admin:" } }, { key: { startsWith: "auth:" } }] },
  });
  await db.auditLog.deleteMany({ where: { ip } });
  // Fresh accounts: the tests change addresses and end sessions.
  await removeUsers(`@${domain}`);
  admin = await signedInAdmin({ twoFactor: true });
  otherAdmin = await signedInAdmin({ twoFactor: true });
  adminWithout2fa = await signedInAdmin({ twoFactor: false });
  customer = await signedInCustomer();
  cache.updateTag.mockClear();
  actAs(admin.cookie);
});

const save = async (settings: SettingsFormInput) =>
  updateSettings({ version: (await getSettingsForm()).version, settings });

const saveBank = async (
  bank: typeof account | null = account,
  proof: { password: string; code: string } = confirmation(),
) =>
  updateBankAccount({
    version: (await getBankAccount()).version,
    account: bank,
    confirmation: proof,
  });

const auditRows = () => db.auditLog.findMany({ where: { ip }, orderBy: { createdAt: "asc" } });

async function makeCart() {
  const { id } = await db.cart.create({
    data: {
      tokenHash: hashCartToken(createCartToken()),
      expiresAt: new Date(Date.now() + 86_400_000),
      items: { create: [{ productId, quantity: 1 }] },
    },
  });
  return id;
}

async function place(legal?: { terms: string; privacy: string }) {
  const cartId = await makeCart();
  return createOrder({
    data: checkoutSchema.parse({
      contact: { name: "Jan Testowy", email, phone: "600100200" },
      shipping: { carrier: ShippingCarrier.INPOST_LOCKER, pickupPointId: "MCK01A" },
      payment: { method: PaymentMethod.ONLINE },
      invoice: { wantsInvoice: false },
      consents: { terms: true, privacy: true },
      shown: legal && { totalGross: 6599, pieces: 1, legal },
    }),
    cartId,
    userId: null,
  });
}

describe("access", () => {
  it.each([
    ["nobody", () => undefined],
    ["a customer", () => customer.cookie],
    ["an admin without 2FA", () => adminWithout2fa.cookie],
  ])("refuses %s", async (_, cookie) => {
    const { version } = await getSettingsForm();
    const bank = await getBankAccount();
    const terms = await getLegalForm(LegalDocumentKind.TERMS);
    actAs(cookie());
    const answers = [
      await updateSettings({ version, settings: settingsInput() }),
      await updateBankAccount({ version: bank.version, account, confirmation: confirmation() }),
      await requestAdminEmail({ email: `nowy@${domain}`, ...confirmation() }),
      await confirmAdminEmail({ token: "x".repeat(43) }),
      await updateLegalDraft({
        kind: "TERMS",
        version: terms.version,
        document: { content: richText("Tekst") },
      }),
      await publishLegal({ kind: "TERMS", version: terms.version }),
    ];
    for (const answer of answers) expect(answer).toEqual(refused("unauthorized"));
    expect(mails).toEqual([]);
    expect(await getBankAccount()).toEqual(bank);
    expect(await getSettingsForm()).toMatchObject({ version });
  });
});

describe("store settings", () => {
  it("saves the details, refreshes the shop and logs only what changed", async () => {
    await save(settingsInput({ company: emptyCompany, contactEmail: "", contactPhone: "" }));
    expect(await fetchShopDetails()).toMatchObject({
      company: null,
      contact: { email: null, phone: null },
    });
    expect(await save(settingsInput())).toMatchObject({ ok: true });
    expect(cache.updateTag).toHaveBeenCalled();
    expect(await fetchShopDetails()).toMatchObject({
      company: { name: "Firma Testowa sp. z o.o.", nip: "1234563218", city: "Warszawa" },
      contact: { email: "kontakt@example.com", phone: "600100200" },
    });
    expect(await notificationRecipients()).toEqual(["biuro@example.com"]);
    const rows = await auditRows();
    expect(rows.at(-1)).toMatchObject({
      action: "store_settings.update",
      after: { changedFields: ["company", "contact"] },
    });
    expect(JSON.stringify(rows)).not.toMatch(/Testowa|1234563218|example\.com|600100200/);
  });

  it("shows the producer only when it is complete, and logs none of it", async () => {
    await save(settingsInput());
    expect(await fetchShopDetails()).toMatchObject({ producer: null });
    const half = { ...producerInput, email: "" };
    expect(await save(settingsInput({ producer: half }))).toMatchObject({ ok: false });
    cache.updateTag.mockClear();
    expect(await save(settingsInput({ producer: producerInput }))).toMatchObject({ ok: true });
    expect(cache.updateTag).toHaveBeenCalledWith("catalog");
    expect(await fetchShopDetails()).toMatchObject({
      producer: { name: "Producent Testowy", city: "Warszawa", email: "producent@example.com" },
    });
    expect((await getSettingsForm()).values.producer).toEqual(producerInput);
    const rows = await auditRows();
    expect(rows.at(-1)).toMatchObject({ after: { changedFields: ["producer"] } });
    expect(JSON.stringify(rows)).not.toMatch(/Producent|producent@|Fikcyjna 9/);

    await save(settingsInput());
    expect(await fetchShopDetails()).toMatchObject({ producer: null });
  });

  it("tells the admin and the earlier addresses when the recipients change", async () => {
    await save(settingsInput());
    mails = [];
    await save(settingsInput({ notificationEmails: "obcy@example.net" }));
    expect(mails.map(({ to }) => to)).toEqual([admin.email, "biuro@example.com"]);
    mails = [];
    await save(settingsInput({ notificationEmails: "obcy@example.net", contactPhone: "" }));
    expect(mails).toEqual([]);

    await save(settingsInput({ notificationEmails: "" }));
    mails = [];
    await save(settingsInput({ notificationEmails: "obcy@example.net" }));
    expect(mails.map(({ to }) => to)).toEqual([admin.email, process.env.ADMIN_NOTIFY_EMAIL]);
  });

  it("falls back to the address in .env for the notifications", async () => {
    await save(settingsInput({ notificationEmails: "" }));
    expect(await notificationRecipients()).toEqual([process.env.ADMIN_NOTIFY_EMAIL]);
  });

  it("does not overwrite a save from another tab", async () => {
    const { version } = await getSettingsForm();
    const answers = await Promise.all(
      ["Pierwszy", "Drugi"].map((infoBarText) =>
        updateSettings({ version, settings: settingsInput({ infoBarText }) }),
      ),
    );
    expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
    expect(answers).toContainEqual(refused("settings_changed"));
  });
});

describe("bank account", () => {
  it("changes it, tells the admin and the shop, and keeps the number out of the log", async () => {
    await save(settingsInput());
    mails = [];
    expect(await saveBank()).toMatchObject({ ok: true, data: { notified: true } });
    expect((await getBankAccount()).account).toEqual({
      ...account,
      accountNumber: "PL83 1010 1023 0000 2613 9510 0000",
    });
    // One message each: nobody sees the others' addresses.
    expect(mails.map(({ to }) => to)).toEqual([admin.email, "biuro@example.com"]);
    expect(mails[0]!.text).toContain("0000");
    expect(mails[0]!.text).not.toMatch(/1010\s?1023/);
    const rows = await auditRows();
    expect(rows.at(-1)).toMatchObject({
      action: "bank_account.update",
      actorId: admin.userId,
      after: { accountEnding: "0000" },
    });
    expect(JSON.stringify(rows)).not.toMatch(/1010\s?1023|Firma Testowa/);
  });

  it("needs both the password and the code", async () => {
    const before = await getBankAccount();
    const { password, code } = confirmation();
    for (const proof of [
      { password: "Wrong-password-1", code },
      { password, code: code === "000000" ? "000001" : "000000" },
      { password, code: totpFromUri(otherAdmin.totpUri) },
    ]) {
      expect(await saveBank(account, proof)).toEqual(refused("not_confirmed"));
    }
    expect(await saveBank(account, { password, code: "" })).toEqual(refused("invalid_input"));
    expect(await getBankAccount()).toEqual(before);
    expect(mails).toEqual([]);
    expect(await auditRows()).toEqual([]);
  });

  it("takes a code once, also when it comes twice at the same time", async () => {
    const proof = confirmation();
    const { version } = await getBankAccount();
    const answers = await Promise.all(
      [1, 2].map(() => updateBankAccount({ version, account, confirmation: proof })),
    );
    expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
    expect(answers).toContainEqual(refused("not_confirmed"));
    expect(await saveBank(null, proof)).toEqual(refused("not_confirmed"));
  });

  it("stops guessing after five attempts, even with the right answer", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(await saveBank(account, { password: "Wrong-password-1", code: "123456" })).toEqual(
        refused("not_confirmed"),
      );
    }
    expect(await saveBank()).toEqual(refused("rate_limited"));
    expect(await requestAdminEmail({ email: `nowy@${domain}`, ...confirmation() })).toEqual(
      refused("rate_limited"),
    );
  });

  it("refuses a wrong number and a page that is out of date", async () => {
    await db.storeSetting.deleteMany({ where: { key: bankTransferDetailsKey } });
    const { version } = await getBankAccount();
    expect(
      await saveBank({ ...account, accountNumber: "83 1010 1023 0000 2613 9510 0001" }),
    ).toEqual(refused("invalid_input"));
    expect(await saveBank()).toMatchObject({ ok: true });
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
    expect(
      await updateBankAccount({ version, account: null, confirmation: confirmation() }),
    ).toEqual(refused("settings_changed"));
  });

  it("takes bank transfer out of the checkout when it is removed", async () => {
    await saveBank();
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
    expect((await loadCheckoutView(await makeCart())).paymentMethods).toContain("BANK_TRANSFER");
    expect(await saveBank(null)).toMatchObject({ ok: true });
    expect((await loadCheckoutView(await makeCart())).paymentMethods).not.toContain(
      "BANK_TRANSFER",
    );
    expect(mails.at(-1)!.text).toContain("usunięty");
  });

  it("stays changed when the e-mail cannot be sent, and says so", async () => {
    vi.spyOn(mailer, "send").mockRejectedValue(new Error("no server"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await saveBank()).toMatchObject({ ok: true, data: { notified: false } });
  });

  it("neither makes nor changes a session", async () => {
    const read = () => db.session.findMany({ orderBy: { id: "asc" }, select: { token: true } });
    const before = await read();
    await saveBank();
    expect(await read()).toEqual(before);
  });
});

describe("the admin's e-mail", () => {
  const newEmail = `nowy.adres@${domain}`;

  async function requested(address = newEmail) {
    const answer = await requestAdminEmail({ email: address, ...confirmation() });
    if (!answer.ok) throw new Error(answer.error);
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
    const link = mails
      .filter(({ to }) => to === address)
      .at(-1)!
      .text.match(/https?:\/\/\S+#token=[\w-]+/)?.[0];
    return new URLSearchParams(new URL(link ?? "").hash.slice(1)).get("token") ?? "";
  }
  const emailOf = async (userId: string) =>
    (await db.user.findUniqueOrThrow({ where: { id: userId } })).email;

  it("changes only after the link to the new address, in the same admin's session", async () => {
    const elsewhere = await signIn(admin.email, admin.password);
    // A half-done sign-in: the password was right, the code is still missing.
    expect(elsewhere.response).toMatchObject({ twoFactorRedirect: true });
    await db.session.create({
      data: {
        id: `${prefix}-session`,
        token: `${prefix}-token`,
        userId: admin.userId,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });

    const token = await requested();
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(mails.map(({ to }) => to)).toEqual([admin.email, newEmail]);
    expect(mails[0]!.text).toContain(newEmail);
    expect(mails[0]!.text).not.toContain("token=");
    expect(await emailOf(admin.userId)).toBe(admin.email);
    const stored = await db.verification.findMany();
    expect(JSON.stringify(stored)).not.toContain(token);

    expect(await confirmAdminEmail({ token })).toMatchObject({ ok: true });
    expect(await emailOf(admin.userId)).toBe(newEmail);
    // Only the session that confirmed is left, and it is still an admin's.
    expect(await db.session.count({ where: { userId: admin.userId } })).toBe(1);
    expect((await getSession(request.headers))?.user.email).toBe(newEmail);
    expect(await db.verification.count({ where: { value: admin.userId } })).toBe(0);
    expect(mails.slice(2).map(({ to }) => to)).toEqual([admin.email, newEmail]);

    const rows = await auditRows();
    expect(rows.map(({ action }) => action)).toEqual(["admin_email.request", "admin_email.change"]);
    expect(JSON.stringify(rows)).not.toContain("@");
    expect(JSON.stringify(rows)).not.toContain(token);

    // The new address still needs the second factor.
    const again = await signIn(newEmail, admin.password);
    expect(again.response).toMatchObject({ twoFactorRedirect: true });
    expect(await db.session.count({ where: { userId: admin.userId } })).toBe(1);
  });

  it("refuses a session that ended while the change waited", async () => {
    const token = await requested();
    const session = await getSession(request.headers);
    const actor = { actorId: admin.userId, ip };
    await db.session.deleteMany({ where: { userId: admin.userId } });
    await expect(confirmAdminEmailChange(token, session!.session.id, actor)).rejects.toMatchObject({
      code: "invalid_token",
    });
    expect(await emailOf(admin.userId)).toBe(admin.email);
  });

  it("uses a link once", async () => {
    const token = await requested();
    const answers = await Promise.all([1, 2].map(() => confirmAdminEmail({ token })));
    expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
    expect(answers).toContainEqual(refused("invalid_token"));
    expect(await confirmAdminEmail({ token })).toEqual(refused("invalid_token"));
  });

  it("refuses an expired, an earlier and a made-up link", async () => {
    const first = await requested();
    const second = await requested(`inny@${domain}`);
    expect(await confirmAdminEmail({ token: first })).toEqual(refused("invalid_token"));
    expect(await confirmAdminEmail({ token: "x".repeat(43) })).toEqual(refused("invalid_token"));
    await db.verification.updateMany({
      where: { identifier: { startsWith: "admin-email:" } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await confirmAdminEmail({ token: second })).toEqual(refused("invalid_token"));
    expect(await emailOf(admin.userId)).toBe(admin.email);
  });

  it("gives the link to nobody else", async () => {
    const token = await requested();
    for (const [cookie, error] of [
      [otherAdmin.cookie, "invalid_token"],
      [adminWithout2fa.cookie, "unauthorized"],
      [customer.cookie, "unauthorized"],
      [undefined, "unauthorized"],
    ] as const) {
      actAs(cookie);
      expect(await confirmAdminEmail({ token })).toEqual(refused(error));
    }
    expect(await emailOf(admin.userId)).toBe(admin.email);
    expect(await emailOf(otherAdmin.userId)).toBe(otherAdmin.email);
    // The attempts of others did not use it up.
    actAs(admin.cookie);
    expect(await confirmAdminEmail({ token })).toMatchObject({ ok: true });
  });

  it("refuses an address that is taken, also one taken since", async () => {
    expect(await requestAdminEmail({ email: otherAdmin.email, ...confirmation() })).toEqual(
      refused("email_taken"),
    );
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
    expect(await requestAdminEmail({ email: admin.email, ...confirmation() })).toEqual(
      refused("same_email"),
    );
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
    const token = await requested();
    await db.user.update({ where: { id: otherAdmin.userId }, data: { email: newEmail } });
    expect(await confirmAdminEmail({ token })).toEqual(refused("email_taken"));
    expect(await emailOf(admin.userId)).toBe(admin.email);
  });

  it("needs both the password and the code", async () => {
    const { password, code } = confirmation();
    expect(
      await requestAdminEmail({ email: newEmail, password: "Wrong-password-1", code }),
    ).toEqual(refused("not_confirmed"));
    expect(await requestAdminEmail({ email: newEmail, password, code: "000000" })).toEqual(
      refused("not_confirmed"),
    );
    expect(mails).toEqual([]);
    expect(
      await db.verification.count({
        where: {
          identifier: { startsWith: "admin-email:" },
          value: { contains: admin.userId },
        },
      }),
    ).toBe(0);
  });
});

describe("legal texts", () => {
  const { TERMS, PRIVACY } = LegalDocumentKind;
  const day = warsawDayKey(new Date());

  beforeEach(async () => {
    await db.legalDocumentVersion.deleteMany();
    await db.storeSetting.deleteMany({ where: { key: { startsWith: "legalDraft." } } });
  });

  const draft = async (kind: LegalDocumentKind, text: string) =>
    updateLegalDraft({
      kind,
      version: (await getLegalForm(kind)).version,
      document: { content: richText(text) },
    });
  const publish = async (kind: LegalDocumentKind) =>
    publishLegal({ kind, version: (await getLegalForm(kind)).version });
  const plain = (text: RichText | undefined) => JSON.stringify(text ?? null);

  it("shows a draft to nobody until it is published", async () => {
    expect((await getLegalForm(TERMS)).published).toEqual([]);
    expect(await publish(TERMS)).toEqual(refused("nothing_to_publish"));
    expect(await draft(TERMS, "Pierwsza wersja")).toMatchObject({ ok: true });
    expect(await fetchLegalDocument(TERMS)).toBeNull();
    expect(await getLegalForm(TERMS)).toMatchObject({ hasDraft: true });

    expect(await publish(TERMS)).toMatchObject({ ok: true });
    expect(cache.updateTag).toHaveBeenCalled();
    const published = await fetchLegalDocument(TERMS);
    expect(published?.version).toBe(day);
    expect(plain(published?.content)).toContain("Pierwsza wersja");
    expect(await getLegalForm(TERMS)).toMatchObject({ hasDraft: false });
    expect((await auditRows()).at(-1)).toMatchObject({
      action: "legal_document.publish",
      after: { version: day },
    });
  });

  it("refuses a text with an empty place", async () => {
    await draft(TERMS, "Sprzedawcą jest [NAZWA FIRMY].");
    expect(await publish(TERMS)).toEqual(refused("placeholders_left"));
    expect(await fetchLegalDocument(TERMS)).toBeNull();
  });

  it("keeps every version as it was", async () => {
    await draft(TERMS, "Pierwsza wersja");
    await publish(TERMS);
    await draft(TERMS, "Druga wersja");
    await publish(TERMS);
    const { published } = await getLegalForm(TERMS);
    expect(published.map(({ version }) => version)).toEqual([`${day}-2`, day]);
    const first = await db.legalDocumentVersion.findFirstOrThrow({ where: { version: day } });
    expect(JSON.stringify(first.content)).toContain("Pierwsza wersja");
    await expect(
      db.legalDocumentVersion.update({ where: { id: first.id }, data: { version: "2020-01-01" } }),
    ).rejects.toThrow();
  });

  it("does not publish over a change from another tab", async () => {
    await draft(TERMS, "Pierwszy szkic");
    const { version } = await getLegalForm(TERMS);
    await draft(TERMS, "Drugi szkic");
    expect(await publishLegal({ kind: TERMS, version })).toEqual(refused("settings_changed"));
    expect(
      await updateLegalDraft({ kind: TERMS, version, document: { content: richText("Trzeci") } }),
    ).toEqual(refused("settings_changed"));
  });

  it("writes the accepted versions on the order and its consents", async () => {
    const versionsOf = async (result: Awaited<ReturnType<typeof place>>) => {
      if (!result.ok) throw new Error(result.error);
      const order = await db.order.findUniqueOrThrow({ where: { id: result.order.id } });
      const consents = await db.consent.findMany({
        where: { orderId: order.id },
        orderBy: { type: "asc" },
      });
      return {
        order: [order.termsVersion, order.privacyVersion],
        consents: Object.fromEntries(
          consents.map(({ type, documentVersion }) => [type, documentVersion]),
        ),
      };
    };
    expect(await versionsOf(await place())).toEqual({
      order: [templateVersion, templateVersion],
      consents: { TERMS: templateVersion, PRIVACY: templateVersion },
    });

    const seen = (await loadCheckoutView(await makeCart())).legalVersions;
    await draft(TERMS, "Nowy regulamin");
    await publish(TERMS);
    // The customer accepted the text from before.
    expect(await place(seen)).toMatchObject(refused("terms_changed"));
    const now = (await loadCheckoutView(await makeCart())).legalVersions;
    expect(now).toEqual({ terms: day, privacy: templateVersion });
    expect(await versionsOf(await place(now))).toEqual({
      order: [day, templateVersion],
      consents: { TERMS: day, PRIVACY: templateVersion },
    });
  });

  it("records the version in force with a new account", async () => {
    await draft(PRIVACY, "Nowa polityka");
    await publish(PRIVACY);
    const address = `konto@${domain}`;
    // Opened before the new policy.
    const outdated = { terms: templateVersion, privacy: templateVersion };
    await expect(
      auth.api.signUpEmail({
        body: {
          name: "Jan Testowy",
          email: address,
          password: "Customer-password-1",
          acceptTerms: true,
          legalVersions: outdated,
        } as never,
        headers: requestHeaders({ ip }),
      }),
    ).rejects.toMatchObject({ body: { code: "TERMS_CHANGED" } });
    await signUp(address, "Customer-password-1");
    await openLink(authMails.verify.find(({ to }) => to === address)!.url);
    const user = await db.user.findUniqueOrThrow({ where: { email: address } });
    const consents = await db.consent.findMany({ where: { userId: user.id } });
    expect(
      Object.fromEntries(consents.map(({ type, documentVersion }) => [type, documentVersion])),
    ).toEqual({ TERMS: templateVersion, PRIVACY: day });
  });

  it("records what was accepted even when a new text comes out during the sign-up", async () => {
    const address = `w.trakcie@${domain}`;
    const legalVersions = await currentLegalVersions();
    // The password check runs after the versions are compared and before the account exists.
    vi.spyOn(passwordCheck, "checkPasswordLeak").mockImplementation(async () => {
      await draft(TERMS, "Wydany w trakcie");
      await publish(TERMS);
      return "ok";
    });
    await auth.api.signUpEmail({
      body: {
        name: "Jan Testowy",
        email: address,
        password: "Customer-password-1",
        acceptTerms: true,
        legalVersions,
      } as never,
      headers: requestHeaders({ ip }),
    });
    const { terms } = await currentLegalVersions();
    expect(terms).toBe(day);
    const consent = await db.consent.findFirstOrThrow({
      where: { type: "TERMS", emailHmac: emailHmac(address) },
    });
    expect(consent.documentVersion).toBe(templateVersion);
  });

  it("fills the template with the details of the shop and leaves the rest to the owner", async () => {
    await save(settingsInput());
    const { content } = await getLegalForm(TERMS);
    expect(plain(content)).toContain("Firma Testowa sp. z o.o.");
    expect(plain(content)).toContain("[TREŚĆ DO UZUPEŁNIENIA PRZEZ PRAWNIKA]");
  });
});

describe("contact address in e-mails", () => {
  it("is in the footer, and never as an empty place", async () => {
    await save(settingsInput());
    await saveBank();
    expect(mails.at(-1)!.text).toContain("napisz na kontakt@example.com.");
    await save(settingsInput({ contactEmail: "" }));
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
    await saveBank(null);
    expect(mails.at(-1)!.text).toContain("Odpowiedz na tę wiadomość.");
    expect(mails.at(-1)!.text).not.toMatch(/\[[A-Z]/);
  });
});
