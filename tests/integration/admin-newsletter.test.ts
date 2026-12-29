import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

import { POST as exportNewsletter } from "@/app/api/admin/newsletter/export/route";
import { ConsentType } from "@/generated/prisma/enums";
import { listSubscribers, subscribersPageSize } from "@/lib/admin/newsletter";
import { searchSubscribers } from "@/lib/admin/newsletter-actions";
import * as passwordCheck from "@/lib/auth/password-check";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { readUnsubscribeToken } from "@/lib/newsletter/links";
import { unsubscribe } from "@/lib/newsletter/subscription";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

// Stage 14d: who gets the newsletter now, in the panel and in the file for the mailing program.

const domain = "admin-newsletter.example.com";
const ip = "203.0.113.92";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; email: string; cookie: string };
let others: (string | undefined)[];
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const newEmail = (name = "osoba") => `${name}.${randomUUID()}@${domain}`;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

async function removeFixtures() {
  await db.newsletterSubscriber.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
  await db.auditLog.deleteMany({ where: { ip } });
  await removeUsers(`@${domain}`);
}

beforeAll(async () => {
  await removeFixtures();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  others = [
    undefined,
    (await signedInCustomer()).cookie,
    (await signedInAdmin({ twoFactor: false })).cookie,
  ];
});
afterAll(removeFixtures);

beforeEach(async () => {
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  await db.auditLog.deleteMany({ where: { ip } });
  actAs(admin.cookie);
});

type AccountData = { marketingConsent?: boolean; emailVerified?: boolean };

const addAccount = (email: string, data: AccountData = {}) =>
  db.user.create({
    data: {
      id: randomUUID(),
      name: "Jan Testowy",
      email,
      emailVerified: true,
      marketingConsent: true,
      ...data,
    },
  });

const addConsent = (userId: string, granted: boolean, source: string, createdAt: Date) =>
  db.consent.create({
    data: {
      type: ConsentType.NEWSLETTER,
      granted,
      source,
      documentVersion: "test",
      userId,
      createdAt,
    },
  });

const addGuest = (email: string, confirmedAt: Date | null = new Date()) =>
  db.newsletterSubscriber.create({
    data: { email, emailHmac: emailHmac(email), requestedAt: new Date(), confirmedAt },
  });

async function find(phrase: string) {
  const answer = await searchSubscribers({ phrase });
  if (!answer.ok) throw new Error(answer.error);
  return answer.data.rows;
}

// As whoever actAs() signed in.
const requestExport = (site = "same-origin") => {
  const headers = new Headers(request.headers);
  headers.set("sec-fetch-site", site);
  return exportNewsletter(
    new Request("http://localhost:3000/api/admin/newsletter/export", {
      method: "POST",
      headers,
      body: "{}",
    }),
  );
};

// The rows of the file for the addresses of this suite.
async function exportedRows() {
  const response = await requestExport();
  expect(response.status).toBe(200);
  const csv = await response.text();
  return csv
    .split("\r\n")
    .filter((line) => line.includes(`@${domain}`))
    .map((line) => line.split(";"));
}

describe("who is on the list", () => {
  it("lists confirmed accounts with the switch on, with their newest consent", async () => {
    const email = newEmail();
    const { id } = await addAccount(email);
    await addConsent(id, true, "sign-up", daysAgo(9));
    await addConsent(id, false, "account", daysAgo(8));
    await addConsent(id, true, "account", daysAgo(7));
    const rows = await find(email);
    expect(rows).toMatchObject([{ email, source: "account" }]);
    expect(rows[0]?.consentAt?.getTime()).toBeCloseTo(daysAgo(7).getTime(), -4);
  });

  it("leaves out whoever has not confirmed or has withdrawn, whatever the consents say", async () => {
    const withdrawn = await addAccount(newEmail(), { marketingConsent: false });
    await addConsent(withdrawn.id, true, "account", daysAgo(1));
    const unconfirmed = await addAccount(newEmail(), { emailVerified: false });
    const waiting = await addGuest(newEmail(), null);
    for (const { email } of [withdrawn, unconfirmed, waiting]) {
      await expect(find(email)).resolves.toEqual([]);
    }
  });

  it("lists a guest from the confirmation, and an address that is also an account only once", async () => {
    const guest = newEmail();
    await addGuest(guest, daysAgo(3));
    await expect(find(guest)).resolves.toMatchObject([
      { email: guest, source: "newsletter-confirmation" },
    ]);

    const both = newEmail();
    await addAccount(both);
    await addGuest(both);
    await expect(find(both)).resolves.toEqual([{ email: both, consentAt: null, source: null }]);

    // The account has the switch off, but its address was confirmed as a guest.
    const off = newEmail();
    await addAccount(off, { marketingConsent: false });
    await addGuest(off);
    await expect(find(off)).resolves.toHaveLength(1);
  });

  it("comes in pages, and a page past the end shows the last one", async () => {
    await db.newsletterSubscriber.createMany({
      data: Array.from({ length: subscribersPageSize + 1 }, () => newEmail("strona")).map(
        (email) => ({
          email,
          emailHmac: emailHmac(email),
          requestedAt: new Date(),
          confirmedAt: new Date(),
        }),
      ),
    });
    const first = await listSubscribers(1);
    expect(first.subscribers).toHaveLength(subscribersPageSize);
    expect(first.totalPages).toBeGreaterThan(1);
    const last = await listSubscribers(99_999);
    expect(last.page).toBe(last.totalPages);
    const second = await listSubscribers(2);
    const emails = new Set(first.subscribers.map(({ email }) => email));
    expect(second.subscribers.filter(({ email }) => emails.has(email))).toEqual([]);
    await expect(searchSubscribers({ phrase: "strona." })).resolves.toMatchObject({
      ok: true,
      data: { hasMore: true },
    });
  });
});

describe("the file for the mailing program", () => {
  it("holds a link that takes exactly this address off the list", async () => {
    const account = await addAccount(newEmail("konto"));
    // The same person also confirmed the address as a guest; one click ends both.
    await addGuest(account.email);
    const guest = newEmail("gosc");
    await addGuest(guest, daysAgo(2));

    const rows = await exportedRows();
    const linkOf = (email: string) => rows.find(([address]) => address === email)?.at(-1) ?? "";
    expect(linkOf(guest)).toMatch(/^http:\/\/localhost:3000\/newsletter\/wypisz\//);
    const token = (email: string) => linkOf(email).split("/").at(-1)!;
    expect(readUnsubscribeToken(token(account.email))).toEqual({
      kind: "account",
      userId: account.id,
    });
    expect(readUnsubscribeToken(token(guest))).toEqual({
      kind: "guest",
      emailHmac: emailHmac(guest),
    });

    await unsubscribe(token(guest));
    await unsubscribe(token(account.email));
    const after = (await exportedRows()).map(([email]) => email);
    expect(after).not.toContain(guest);
    expect(after).not.toContain(account.email);
  });

  it("is kept by no cache and leaves only a number in the audit log", async () => {
    const email = newEmail();
    await addGuest(email);
    const response = await requestExport();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="newsletter-\d{4}-\d\d-\d\d\.csv"$/,
    );
    const entries = await db.auditLog.findMany({ where: { ip, action: "newsletter.export" } });
    expect(entries).toHaveLength(1);
    expect(entries[0]?.after).toEqual({ rows: expect.any(Number) });
    expect(JSON.stringify(entries)).not.toContain("@");
  });

  it("is refused to everyone but an admin with 2FA, and to other pages", async () => {
    for (const cookie of others) {
      actAs(cookie);
      expect((await requestExport()).status).toBeGreaterThanOrEqual(401);
      await expect(searchSubscribers({ phrase: domain })).resolves.toEqual({
        ok: false,
        error: "unauthorized",
      });
    }
    actAs(admin.cookie);
    expect((await requestExport("cross-site")).status).toBe(403);
    await expect(db.auditLog.count({ where: { action: "newsletter.export", ip } })).resolves.toBe(
      0,
    );
  });
});
