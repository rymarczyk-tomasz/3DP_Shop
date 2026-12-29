import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  headers: new Headers({ "x-forwarded-for": "203.0.113.91" }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
  headers: async () => request.headers,
}));

import { ConsentType, OrderStatus } from "@/generated/prisma/enums";
import { recordsOfAccount } from "@/lib/account/customer-records";
import { eraseAccount, eraseGuest } from "@/lib/account/delete-account";
import { buildAccountExport } from "@/lib/account/export";
import { getAdminCustomer } from "@/lib/admin/customers";
import { emailHmac } from "@/lib/crypto";
import { runRetention } from "@/lib/cron/retention";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import {
  confirmNewsletterAction,
  requestUnsubscribeLinkAction,
  unsubscribeAction,
} from "@/lib/newsletter/actions";
import { retryNewsletterConfirmations, sendNewsletterConfirmation } from "@/lib/newsletter/emails";
import { confirmationToken, unsubscribeToken } from "@/lib/newsletter/links";
import {
  adoptGuestNewsletter,
  confirmationLifetimeMs,
  confirmGuestNewsletter,
  unsubscribe,
} from "@/lib/newsletter/subscription";
import { createBuyer } from "./helpers/buyer";

const buyer = createBuyer("newsletter-test");
const minute = 60 * 1000;
const consents = { terms: true, privacy: true, newsletter: true } as const;
const ok = { ok: true };
const invalid = { ok: false, error: "invalid_token" };
let mails: MailMessage[] = [];

async function removeNewsletter() {
  const inTest = { email: { endsWith: `@${buyer.domain}` } };
  await db.newsletterSubscriber.deleteMany({ where: inTest });
  await db.consent.deleteMany({
    where: { emailHmac: { in: usedAddresses.map((email) => emailHmac(email)) } },
  });
}

const usedAddresses: string[] = [];
const newEmail = () => {
  const email = `list.${randomUUID()}@${buyer.domain}`;
  usedAddresses.push(email);
  return email;
};

beforeAll(buyer.create);
beforeEach(async () => {
  vi.restoreAllMocks();
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "newsletter:" } } });
});
afterAll(async () => {
  await removeNewsletter();
  await buyer.remove();
});

const contact = (email: string) => ({ name: "Jan Testowy", email, phone: "600100200" });

// An order of a guest who ticked the box, with the e-mail the checkout sends afterwards.
async function guestAsks(email = newEmail(), now?: Date) {
  const order = await buyer.order({ contact: contact(email), consents }, { now });
  await sendNewsletterConfirmation(email, now);
  const row = await rowOf(email);
  return { email, order, token: row ? confirmationToken(row) : "" };
}

async function subscribedGuest() {
  const guest = await guestAsks();
  await expect(confirmNewsletterAction(guest.token)).resolves.toEqual(ok);
  return { ...guest, link: unsubscribeToken({ kind: "guest", emailHmac: emailHmac(guest.email) }) };
}

const rowOf = (email: string) =>
  db.newsletterSubscriber.findUnique({ where: { emailHmac: emailHmac(email) } });

const historyOf = async (email: string) =>
  (
    await db.consent.findMany({
      where: { type: ConsentType.NEWSLETTER, emailHmac: emailHmac(email) },
      orderBy: { createdAt: "asc" },
    })
  ).map(({ granted, source }) => `${granted ? "+" : "-"}${source}`);

async function accountWith(email: string, data: { marketingConsent?: boolean } = {}) {
  const id = randomUUID();
  return db.user.create({
    data: { id, name: "Jan Testowy", email, emailVerified: true, ...data },
  });
}

const hasNewsletter = async (id: string) =>
  (await db.user.findUniqueOrThrow({ where: { id } })).marketingConsent;

describe("the box at the checkout of a guest", () => {
  it("subscribes nobody before the button behind the link in the e-mail", async () => {
    const { email, token } = await guestAsks();
    expect(await rowOf(email)).toMatchObject({ confirmedAt: null, confirmationAttempts: 1 });
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: email });
    expect(mails[0]!.html).toContain(`/newsletter/potwierdz/${token}`);

    await expect(confirmNewsletterAction(token)).resolves.toEqual(ok);
    const confirmedAt = (await rowOf(email))?.confirmedAt;
    expect(confirmedAt).toBeInstanceOf(Date);
    // A second click changes nothing.
    await expect(confirmNewsletterAction(token)).resolves.toEqual(ok);
    expect((await rowOf(email))?.confirmedAt).toEqual(confirmedAt);
    expect(await historyOf(email)).toEqual(["+checkout", "+newsletter-confirmation"]);
  });

  it("asks a confirmed address for nothing more", async () => {
    const { email } = await subscribedGuest();
    mails = [];
    await guestAsks(email);
    expect(mails).toEqual([]);
    expect((await rowOf(email))?.confirmedAt).toBeInstanceOf(Date);
  });

  it("stops working after seven days, and the next order sends a new e-mail", async () => {
    const start = new Date();
    const { email, token } = await guestAsks(undefined, start);
    const late = new Date(start.getTime() + confirmationLifetimeMs);
    await expect(confirmGuestNewsletter(token, late)).resolves.toBe(false);
    expect((await rowOf(email))?.confirmedAt).toBeNull();

    const renewed = await guestAsks(email, late);
    expect(mails).toHaveLength(2);
    // The new request does not bring the old link back.
    await expect(confirmGuestNewsletter(token, late)).resolves.toBe(false);
    await expect(confirmGuestNewsletter(renewed.token, late)).resolves.toBe(true);
  });

  it("keeps the first link working when a second order follows soon", async () => {
    const { email, token } = await guestAsks();
    await guestAsks(email);
    await expect(confirmNewsletterAction(token)).resolves.toEqual(ok);
  });

  it("gives every link seven days of its own", async () => {
    const start = new Date();
    const inDays = (days: number) => new Date(start.getTime() + days * 24 * 60 * minute);
    const first = await guestAsks(undefined, start);
    const second = await guestAsks(first.email, inDays(6));
    await expect(confirmGuestNewsletter(first.token, inDays(8))).resolves.toBe(false);
    await expect(confirmGuestNewsletter(second.token, inDays(8))).resolves.toBe(true);
  });

  it("does not count an e-mail of the first order as the e-mail of the second", async () => {
    const { email, token } = await guestAsks();
    await db.newsletterSubscriber.update({
      where: { emailHmac: emailHmac(email) },
      data: { confirmationSentAt: null, confirmationAttempts: 0 },
    });
    const renewed = new Date(Date.now() + minute);
    // The second order comes while the mail server still takes the first e-mail.
    vi.mocked(mailer.send).mockImplementationOnce(async () => {
      await db.newsletterSubscriber.update({
        where: { emailHmac: emailHmac(email) },
        data: { requestedAt: renewed, confirmationSentAt: null, confirmationAttempts: 0 },
      });
    });
    await sendNewsletterConfirmation(email);
    expect(await rowOf(email)).toMatchObject({ confirmationSentAt: null, confirmationAttempts: 0 });
    mails = [];
    await sendNewsletterConfirmation(email);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.html).not.toContain(token);
  });

  it("refuses a link that is not ours", async () => {
    const { email, token } = await guestAsks();
    for (const input of [
      confirmationToken({ id: randomUUID(), requestedAt: new Date() }),
      `${token}x`,
      token.replace(/^[^.]+/, randomUUID()),
      null,
      7,
      "x".repeat(5000),
    ]) {
      await expect(confirmNewsletterAction(input)).resolves.toEqual(invalid);
    }
    expect((await rowOf(email))?.confirmedAt).toBeNull();
  });

  it("keeps the order when the e-mail cannot be sent, and tries again later", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(mailer.send).mockRejectedValue(new Error("down"));
    const { email } = await guestAsks();
    expect(await rowOf(email)).toMatchObject({ confirmationSentAt: null, confirmationAttempts: 1 });

    vi.mocked(mailer.send).mockImplementation(async (message) => {
      mails.push(message);
    });
    // The first attempt may still be running.
    await retryNewsletterConfirmations(new Date());
    expect(mails).toEqual([]);
    const later = new Date(Date.now() + 3 * minute);
    await expect(retryNewsletterConfirmations(later)).resolves.toEqual({
      newsletterConfirmations: 1,
    });
    await retryNewsletterConfirmations(new Date(later.getTime() + 3 * minute));
    expect(mails.map(({ to }) => to)).toEqual([email]);
  });

  it("does not put a personal address in the log when the e-mail fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const email = newEmail();
    vi.mocked(mailer.send).mockRejectedValue(new Error(`550 no such user ${email}`));
    const { token } = await guestAsks(email);
    const lines = JSON.stringify(log.mock.calls);
    expect(lines).toContain("[newsletter]");
    expect(lines).not.toContain(email);
    expect(lines).not.toContain(token);
  });
});

describe("a customer with an account", () => {
  it("needs no confirmation when signed in", async () => {
    const { id, email } = await accountWith(newEmail());
    await buyer.order({ contact: contact(newEmail()), consents }, { userId: id });
    expect(await hasNewsletter(id)).toBe(true);
    expect(await historyOf(email)).toEqual(["+checkout"]);
    expect(await rowOf(email)).toBeNull();
  });

  it("confirms an order placed without signing in for the account", async () => {
    const { id, email } = await accountWith(newEmail());
    const { token } = await guestAsks(email);
    expect(await hasNewsletter(id)).toBe(false);
    await expect(confirmNewsletterAction(token)).resolves.toEqual(ok);
    expect(await hasNewsletter(id)).toBe(true);
    expect(await rowOf(email)).toBeNull();
  });

  it("gets no question about an address that is on the list already", async () => {
    const { email } = await accountWith(newEmail(), { marketingConsent: true });
    await guestAsks(email);
    expect(mails).toEqual([]);
    expect(await rowOf(email)).toBeNull();
  });

  it("takes over what the same address confirmed as a guest, and nothing unconfirmed", async () => {
    const { email } = await subscribedGuest();
    const account = await accountWith(email);
    await adoptGuestNewsletter({ ...account, emailVerified: false });
    expect(await hasNewsletter(account.id)).toBe(false);
    await adoptGuestNewsletter(account);
    expect(await hasNewsletter(account.id)).toBe(true);
    expect(await rowOf(email)).toBeNull();

    const waiting = await guestAsks();
    const other = await accountWith(waiting.email);
    await adoptGuestNewsletter(other);
    expect(await hasNewsletter(other.id)).toBe(false);
    expect(await rowOf(waiting.email)).not.toBeNull();
  });
});

describe("the unsubscribe link", () => {
  it("takes a guest off the list and keeps the consents as proof", async () => {
    const { email, link } = await subscribedGuest();
    await expect(unsubscribeAction(link)).resolves.toEqual(ok);
    // The same answer for someone who is gone already, and no second record.
    await expect(unsubscribeAction(link)).resolves.toEqual(ok);
    expect(await rowOf(email)).toBeNull();
    expect(await historyOf(email)).toEqual([
      "+checkout",
      "+newsletter-confirmation",
      "-newsletter-link",
    ]);
  });

  it("switches the newsletter off in an account, also after a change of its address", async () => {
    const { id } = await accountWith(newEmail(), { marketingConsent: true });
    const link = unsubscribeToken({ kind: "account", userId: id });
    const { email } = await db.user.update({ where: { id }, data: { email: newEmail() } });
    await expect(unsubscribeAction(link)).resolves.toEqual(ok);
    expect(await hasNewsletter(id)).toBe(false);
    expect(await historyOf(email)).toEqual(["-newsletter-link"]);
  });

  it("from the time as a guest still works when the account took the newsletter over", async () => {
    const { email, link } = await subscribedGuest();
    const account = await accountWith(email);
    await adoptGuestNewsletter(account);
    await expect(unsubscribeAction(link)).resolves.toEqual(ok);
    expect(await hasNewsletter(account.id)).toBe(false);
  });

  it("ends a request that still waits, so an old confirmation link does nothing", async () => {
    const { email, token } = await guestAsks();
    const link = unsubscribeToken({ kind: "guest", emailHmac: emailHmac(email) });
    await expect(unsubscribeAction(link)).resolves.toEqual(ok);
    await expect(confirmNewsletterAction(token)).resolves.toEqual(invalid);
  });

  it("changes nobody else, and nothing at all when it is made up", async () => {
    const [first, second] = [await subscribedGuest(), await subscribedGuest()];
    const made = [
      `g.${emailHmac(second.email)}`,
      confirmationToken({ id: randomUUID(), requestedAt: new Date() }),
      "",
      undefined,
      {},
    ];
    for (const input of made) {
      await expect(unsubscribeAction(input)).resolves.toEqual(invalid);
    }
    await unsubscribeAction(first.link);
    expect((await rowOf(second.email))?.confirmedAt).toBeInstanceOf(Date);
  });
});

describe("two things at the same moment", () => {
  // Whichever comes first, the customer who clicked "unsubscribe" is not on the list afterwards.
  it.each([
    ["sign-in", "guest"],
    ["confirmation", "guest"],
    ["sign-in", "account"],
    ["confirmation", "account"],
  ] as const)("a %s never undoes an unsubscribe with the link of the %s", async (other, kind) => {
    for (let turn = 0; turn < 8; turn += 1) {
      const signsIn = other === "sign-in";
      const { email, token } = signsIn ? await subscribedGuest() : await guestAsks();
      const account = await accountWith(email);
      const link = unsubscribeToken(
        kind === "guest" ? { kind, emailHmac: emailHmac(email) } : { kind, userId: account.id },
      );
      const steps = [
        () => (signsIn ? adoptGuestNewsletter(account) : confirmGuestNewsletter(token)),
        () => unsubscribe(link),
      ];
      if (turn % 2) steps.reverse();
      await Promise.all(steps.map((step) => step()));
      expect(await hasNewsletter(account.id)).toBe(false);
      expect(await rowOf(email)).toBeNull();
      expect((await historyOf(email)).at(-1)).toBe("-newsletter-link");
    }
  });

  it("waits for an account that is just being switched on", async () => {
    const { id } = await accountWith(newEmail());
    let left: Promise<boolean> | undefined;
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { marketingConsent: true } });
      left = unsubscribe(unsubscribeToken({ kind: "account", userId: id }));
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await expect(left).resolves.toBe(true);
    expect(await hasNewsletter(id)).toBe(false);
  });

  it("leaves an account alone that is just moving to another address", async () => {
    const { email, link } = await subscribedGuest();
    const account = await accountWith(email);
    await adoptGuestNewsletter(account);
    let left: Promise<boolean> | undefined;
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: account.id }, data: { email: newEmail() } });
      left = unsubscribe(link);
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await expect(left).resolves.toBe(true);
    // The link belongs to the old address only.
    expect(await hasNewsletter(account.id)).toBe(true);
  });

  it("records one withdrawal for two clicks", async () => {
    const { id, email } = await accountWith(newEmail(), { marketingConsent: true });
    const link = unsubscribeToken({ kind: "account", userId: id });
    await Promise.all([unsubscribe(link), unsubscribe(link), unsubscribe(link)]);
    expect(await historyOf(email)).toEqual(["-newsletter-link"]);
  });

  it("never signs up the new address of an account that is just changing it", async () => {
    const { email, token } = await guestAsks();
    const account = await accountWith(email);
    const changed = newEmail();
    let confirmation: Promise<boolean> | undefined;
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: account.id }, data: { email: changed } });
      confirmation = confirmGuestNewsletter(token);
      // Long enough for the confirmation to run into the locked account.
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await expect(confirmation).resolves.toBe(true);
    expect(await hasNewsletter(account.id)).toBe(false);
    expect(await historyOf(changed)).toEqual([]);
    // Only the address that got the link is on the list.
    expect((await rowOf(email))?.confirmedAt).toBeInstanceOf(Date);
  });
});

describe("asking for the link", () => {
  it("answers the same whether the address is on the list or not", async () => {
    const guest = await subscribedGuest();
    const account = await accountWith(newEmail(), { marketingConsent: true });
    const without = await accountWith(newEmail());
    mails = [];
    for (const email of [guest.email.toUpperCase(), account.email, without.email, newEmail()]) {
      await expect(requestUnsubscribeLinkAction({ email })).resolves.toEqual(ok);
    }
    expect(mails).toHaveLength(2);
    expect(mails[0]!.html).toContain(guest.link);
    expect(mails[1]!.html).toContain(unsubscribeToken({ kind: "account", userId: account.id }));
  });

  it("gives the same answer when the e-mail cannot be sent", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { email, link } = await subscribedGuest();
    vi.mocked(mailer.send).mockRejectedValue(new Error(`550 ${email}`));
    await expect(requestUnsubscribeLinkAction({ email })).resolves.toEqual(ok);
    const lines = JSON.stringify(log.mock.calls);
    expect(lines).not.toContain(email);
    expect(lines).not.toContain(link);
  });

  it("sends three links a day to one address, known or not", async () => {
    const { email } = await subscribedGuest();
    mails = [];
    for (const address of [email, newEmail()]) {
      for (let turn = 0; turn < 3; turn += 1) {
        await expect(requestUnsubscribeLinkAction({ email: address })).resolves.toEqual(ok);
      }
      await expect(requestUnsubscribeLinkAction({ email: address })).resolves.toEqual({
        ok: false,
        error: "rate_limited",
      });
    }
    expect(mails).toHaveLength(3);
  });

  it("refuses something that is not an address", async () => {
    for (const input of [null, {}, { email: "abc" }, { email: 5 }]) {
      await expect(requestUnsubscribeLinkAction(input)).resolves.toEqual({
        ok: false,
        error: "invalid_input",
      });
    }
  });

  it("limits the buttons for one address of the network", async () => {
    const { link } = await subscribedGuest();
    const answers = [];
    for (let turn = 0; turn < 31; turn += 1) answers.push(await unsubscribeAction(link));
    expect(answers[29]).toEqual(ok);
    expect(answers[30]).toEqual({ ok: false, error: "rate_limited" });
  });
});

describe("the data of a customer", () => {
  it("loses a request nobody confirmed after seven days, and nothing else", async () => {
    const now = new Date();
    const old = await guestAsks();
    await db.newsletterSubscriber.updateMany({
      where: { emailHmac: emailHmac(old.email) },
      data: { requestedAt: new Date(now.getTime() - confirmationLifetimeMs) },
    });
    const waiting = await guestAsks();
    const confirmed = await subscribedGuest();
    await db.newsletterSubscriber.updateMany({
      where: { emailHmac: emailHmac(confirmed.email) },
      data: { requestedAt: new Date(now.getTime() - 400 * 24 * 60 * minute) },
    });
    expect((await runRetention(now)).newsletterRequests).toBeGreaterThanOrEqual(1);
    expect(await rowOf(old.email)).toBeNull();
    expect(await rowOf(waiting.email)).not.toBeNull();
    expect(await rowOf(confirmed.email)).not.toBeNull();
  });

  it("is in the export and in the panel, and goes with the account", async () => {
    const { email, order } = await subscribedGuest();
    const ref = { kind: "guest", orderNumber: order.number } as const;
    expect(await getAdminCustomer(ref)).toMatchObject({ newsletter: "subscribed" });

    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.DELIVERED } });
    const account = await accountWith(email);
    const exported = await buildAccountExport(account.id);
    expect(exported).toMatchObject({
      newsletterAsGuest: [{ email, confirmedAt: expect.any(Date) }],
    });
    expect(recordsOfAccount({ ...account, emailVerified: false }).newsletter).toEqual({
      id: { in: [] },
    });
    await db.$transaction((tx) => eraseAccount(tx, account.id));
    expect(await rowOf(email)).toBeNull();
  });

  it("goes with a guest the admin deletes", async () => {
    const { email, order } = await subscribedGuest();
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.DELIVERED } });
    await db.$transaction((tx) => eraseGuest(tx, emailHmac(email)));
    expect(await rowOf(email)).toBeNull();
    expect((await historyOf(email)).at(-1)).toBe("-customer-data-deleted");
  });
});
