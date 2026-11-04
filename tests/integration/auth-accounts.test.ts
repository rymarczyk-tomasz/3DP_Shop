import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ConsentType } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import * as passwordCheck from "@/lib/auth/password-check";
import { db } from "@/lib/db";
import {
  captureAuthEmails,
  cookiesFrom,
  errorOf,
  nextIp,
  openLink,
  removeUsers,
  requestHeaders,
  signIn,
  signUp,
} from "./helpers/auth";

const domain = "auth-accounts.example.com";
const password = "Correct-horse-battery-1";
let counter = 0;
const nextEmail = () => `klient.${++counter}.${Date.now()}@${domain}`;

let sent: ReturnType<typeof captureAuthEmails>;

beforeAll(() => removeUsers(`@${domain}`));
afterAll(() => removeUsers(`@${domain}`));

beforeEach(async () => {
  vi.restoreAllMocks();
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
});

async function verifiedCustomer() {
  const email = nextEmail();
  await signUp(email, password);
  const link = sent.verify.find((mail) => mail.to === email);
  if (!link) throw new Error("No verification e-mail");
  await openLink(link.url);
  return email;
}

describe("registration", () => {
  it("needs the terms box", async () => {
    await expect(
      errorOf(
        auth.api.signUpEmail({
          body: { name: "Jan", email: nextEmail(), password },
          headers: requestHeaders(),
        }),
      ),
    ).resolves.toMatchObject({ status: 400, code: "TERMS_REQUIRED" });
  });

  it("creates no session, sends the link and records the consents", async () => {
    const email = nextEmail();
    const result = await signUp(email, password);

    expect(result.token).toBeNull();
    expect(sent.verify.map((mail) => mail.to)).toEqual([email]);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ emailVerified: false, role: "CUSTOMER" });
    const consents = await db.consent.findMany({ where: { userId: user.id } });
    expect(consents.map((consent) => consent.type).sort()).toEqual([
      ConsentType.PRIVACY,
      ConsentType.TERMS,
    ]);
    expect(consents.every((consent) => consent.source === "sign-up")).toBe(true);
  });

  it("answers an existing e-mail exactly like a new one and warns its owner", async () => {
    const email = await verifiedCustomer();
    const fresh = await signUp(nextEmail(), password);
    const repeated = await signUp(email, "Another-long-password-2");

    expect(Object.keys(repeated.user).sort()).toEqual(Object.keys(fresh.user).sort());
    expect(repeated.token).toBeNull();
    expect(repeated.user.email).toBe(email);
    expect(sent.existing).toEqual([email]);
    expect(sent.verify.filter((mail) => mail.to === email)).toHaveLength(1);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await expect(db.consent.count({ where: { userId: user.id } })).resolves.toBe(2);
  });

  it("refuses short and leaked passwords", async () => {
    await expect(errorOf(signUp(nextEmail(), "short-pw1"))).resolves.toMatchObject({
      status: 400,
    });
    vi.mocked(passwordCheck.checkPasswordLeak).mockResolvedValueOnce("compromised");
    await expect(errorOf(signUp(nextEmail(), "P@ssw0rd12345"))).resolves.toMatchObject({
      status: 400,
      code: "PASSWORD_COMPROMISED",
    });
  });
});

describe("sign-in", () => {
  it("gives one answer for an unknown e-mail and a wrong password", async () => {
    const email = await verifiedCustomer();
    const unknown = await errorOf(signIn(`nobody.${Date.now()}@${domain}`, password));
    const wrong = await errorOf(signIn(email, "Wrong-password-123"));

    expect(unknown).toEqual(wrong);
    expect(wrong).toMatchObject({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD" });
  });

  it("asks for the e-mail to be confirmed first", async () => {
    const email = nextEmail();
    await signUp(email, password);
    await expect(errorOf(signIn(email, password))).resolves.toMatchObject({
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
    });
  });

  it("keeps no IP address and only a coarse device in the session", async () => {
    const email = await verifiedCustomer();
    await signIn(email, password);

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const session = await db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(session.ipAddress).toBeNull();
    expect(session.userAgent).toBe("Chrome na Windowsie");
  });

  it("stops the sixth attempt on one account within 15 minutes", async () => {
    const email = await verifiedCustomer();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(errorOf(signIn(email, "Wrong-password-123"))).resolves.toMatchObject({
        status: 401,
      });
    }
    await expect(errorOf(signIn(email, password, { ip: nextIp() }))).resolves.toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
    });
  });
});

describe("password reset", () => {
  it("answers the same for a known and an unknown e-mail and stores only a hash", async () => {
    const email = await verifiedCustomer();
    const known = await auth.api.requestPasswordReset({
      body: { email, redirectTo: "/nowe-haslo" },
      headers: requestHeaders(),
    });
    const unknown = await auth.api.requestPasswordReset({
      body: { email: `nobody.${Date.now()}@${domain}`, redirectTo: "/nowe-haslo" },
      headers: requestHeaders(),
    });
    expect(unknown).toEqual(known);
    expect(sent.reset.map((mail) => mail.to)).toEqual([email]);

    const token = new URL(sent.reset[0]!.url).pathname.split("/").at(-1)!;
    await expect(
      db.verification.count({ where: { identifier: { contains: token } } }),
    ).resolves.toBe(0);
  });

  it("signs every session out and checks the new password for leaks", async () => {
    const email = await verifiedCustomer();
    const first = await signIn(email, password);
    const second = await signIn(email, password);
    await auth.api.requestPasswordReset({
      body: { email, redirectTo: "/nowe-haslo" },
      headers: requestHeaders(),
    });
    const token = new URL(sent.reset.at(-1)!.url).pathname.split("/").at(-1)!;

    vi.mocked(passwordCheck.checkPasswordLeak).mockResolvedValueOnce("compromised");
    await expect(
      errorOf(auth.api.resetPassword({ body: { token, newPassword: "Leaked-password-1" } })),
    ).resolves.toMatchObject({ code: "PASSWORD_COMPROMISED" });

    await auth.api.resetPassword({
      body: { token, newPassword: "Brand-new-password-2" },
      headers: requestHeaders(),
    });
    for (const { cookie } of [first, second]) {
      await expect(
        auth.api.getSession({ headers: requestHeaders({ cookie }) }),
      ).resolves.toBeNull();
    }
    await expect(signIn(email, "Brand-new-password-2")).resolves.toBeDefined();
  });
});

describe("password change", () => {
  it("always signs the other sessions out", async () => {
    const email = await verifiedCustomer();
    const other = await signIn(email, password);
    const current = await signIn(email, password);

    const { headers } = await auth.api.changePassword({
      body: {
        currentPassword: password,
        newPassword: "Changed-password-3",
        revokeOtherSessions: false,
      },
      headers: requestHeaders({ cookie: current.cookie }),
      returnHeaders: true,
    });

    await expect(
      auth.api.getSession({ headers: requestHeaders({ cookie: other.cookie }) }),
    ).resolves.toBeNull();
    const renewed = cookiesFrom(headers) || current.cookie;
    await expect(
      auth.api.getSession({ headers: requestHeaders({ cookie: renewed }) }),
    ).resolves.not.toBeNull();
  });
});
