import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { adminSignInCounterKey } from "@/lib/auth/admin-sign-in-alert";
import * as passwordCheck from "@/lib/auth/password-check";
import { grantAdminRole } from "@/lib/auth/roles";
import { adminSessionMaxAgeMs } from "@/lib/auth/session-rules";
import { db } from "@/lib/db";
import {
  captureAuthEmails,
  errorOf,
  mergeCookies,
  nextIp,
  openLink,
  origin,
  removeUsers,
  requestHeaders,
  signIn,
  signUp,
  totpFromUri,
} from "./helpers/auth";

const domain = "auth-admin.example.com";
const password = "Admin-password-long-1";
let counter = 0;
let sent: ReturnType<typeof captureAuthEmails>;

beforeAll(() => removeUsers(`@${domain}`));
afterAll(() => removeUsers(`@${domain}`));

beforeEach(async () => {
  vi.restoreAllMocks();
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
});

async function newAdmin() {
  const email = `admin.${++counter}.${Date.now()}@${domain}`;
  await signUp(email, password);
  await openLink(sent.verify.find((mail) => mail.to === email)!.url);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  await grantAdminRole(user.id);
  return { email, userId: user.id };
}

// Turns 2FA on the way the setup page does: password, then the first code from the app.
async function adminWith2FA() {
  const admin = await newAdmin();
  const { cookie } = await signIn(admin.email, password);
  const enabled = await auth.api.enableTwoFactor({
    body: { password },
    headers: requestHeaders({ cookie }),
  });
  if (enabled.method !== "totp") throw new Error("Expected a TOTP setup");
  await auth.api.verifyTOTP({
    body: { code: totpFromUri(enabled.totpURI) },
    headers: requestHeaders({ cookie }),
  });
  return { ...admin, totpURI: enabled.totpURI, backupCodes: enabled.backupCodes };
}

// Password step of a sign-in with 2FA: no session yet, only the short-lived 2FA cookie.
async function passwordStep(email: string, pass = password) {
  const result = await signIn(email, pass);
  expect(result.response).toMatchObject({ twoFactorRedirect: true });
  return result.cookie;
}

describe("admin role", () => {
  it("removes social logins and sessions when granted", async () => {
    const email = `promoted.${Date.now()}@${domain}`;
    await signUp(email, password);
    await openLink(sent.verify.find((mail) => mail.to === email)!.url);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await signIn(email, password);
    await db.account.create({
      data: { id: `google-${user.id}`, userId: user.id, accountId: "g-123", providerId: "google" },
    });

    await grantAdminRole(user.id);

    const accounts = await db.account.findMany({ where: { userId: user.id } });
    expect(accounts.map((account) => account.providerId)).toEqual(["credential"]);
    await expect(db.session.count({ where: { userId: user.id } })).resolves.toBe(0);
    await expect(db.user.findUniqueOrThrow({ where: { id: user.id } })).resolves.toMatchObject({
      role: Role.ADMIN,
    });
  });

  it("gives an admin session at most 8 hours", async () => {
    const admin = await newAdmin();
    await signIn(admin.email, password);
    const session = await db.session.findFirstOrThrow({ where: { userId: admin.userId } });
    expect(session.expiresAt.getTime() - session.createdAt.getTime()).toBeLessThanOrEqual(
      adminSessionMaxAgeMs + 1_000,
    );
  });
});

describe("admin two-factor", () => {
  it("shows the backup codes once and stores only their hashes", async () => {
    const admin = await adminWith2FA();
    expect(admin.backupCodes).toHaveLength(10);

    const row = await db.twoFactor.findFirstOrThrow({ where: { userId: admin.userId } });
    for (const code of admin.backupCodes) {
      expect(row.backupCodes).not.toContain(code);
    }
    expect(row.backupCodes).not.toContain(admin.backupCodes[0]!.replace("-", ""));
    await expect(db.user.findUniqueOrThrow({ where: { id: admin.userId } })).resolves.toMatchObject(
      { twoFactorEnabled: true },
    );
  });

  it("asks for the code after the password and signs in with it", async () => {
    const admin = await adminWith2FA();
    const twoFactorCookie = await passwordStep(admin.email);
    await expect(db.session.count({ where: { userId: admin.userId } })).resolves.toBe(1);

    const { headers } = await auth.api.verifyTOTP({
      body: { code: totpFromUri(admin.totpURI) },
      headers: requestHeaders({ cookie: twoFactorCookie }),
      returnHeaders: true,
    });
    const cookie = mergeCookies(
      twoFactorCookie,
      headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    );
    const session = await auth.api.getSession({ headers: requestHeaders({ cookie }) });
    expect(session?.user.email).toBe(admin.email);
  });

  it("locks the second factor after 5 wrong codes, even for the right one", async () => {
    const admin = await adminWith2FA();
    const twoFactorCookie = await passwordStep(admin.email);
    const wrong = totpFromUri(admin.totpURI) === "000000" ? "111111" : "000000";

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const error = await errorOf(
        auth.api.verifyTOTP({
          body: { code: wrong },
          headers: requestHeaders({ cookie: twoFactorCookie, ip: nextIp() }),
        }),
      );
      expect(error.status).toBeGreaterThanOrEqual(400);
    }
    const locked = await errorOf(
      auth.api.verifyTOTP({
        body: { code: totpFromUri(admin.totpURI) },
        headers: requestHeaders({ cookie: twoFactorCookie, ip: nextIp() }),
      }),
    );
    expect(locked.status).toBeGreaterThanOrEqual(400);
    const row = await db.twoFactor.findFirstOrThrow({ where: { userId: admin.userId } });
    expect(row.lockedUntil?.getTime()).toBeGreaterThan(Date.now() + 14 * 60 * 1000);
  });

  // Through the endpoints themselves, so a changed error of the library does not silence the alert.
  it("tells the owner about failed sign-ins, passwords and codes together", async () => {
    await db.rateLimit.deleteMany({ where: { key: adminSignInCounterKey } });
    await db.shopAlert.deleteMany({ where: { kind: "admin_sign_in" } });
    const isOpen = () => db.shopAlert.count({ where: { kind: "admin_sign_in" } });
    const admin = await adminWith2FA();
    const cookie = await passwordStep(admin.email);
    const post = async (path: string, body: object, cookies?: string) => {
      const headers = requestHeaders({ cookie: cookies, ip: nextIp() });
      headers.set("content-type", "application/json");
      const response = await auth.handler(
        new Request(`${origin}/api/auth${path}`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        }),
      );
      expect(response.status).toBeGreaterThanOrEqual(400);
    };
    const wrongPassword = (email: string) =>
      post("/sign-in/email", { email, password: "Not-this-password-1" });
    for (let i = 0; i < 6; i += 1) await wrongPassword(`nobody.${i}@${domain}`);
    const wrong = totpFromUri(admin.totpURI) === "000000" ? "111111" : "000000";
    for (let i = 0; i < 2; i += 1) await post("/two-factor/verify-totp", { code: wrong }, cookie);
    for (let i = 0; i < 2; i += 1) await wrongPassword(admin.email);
    expect(await isOpen()).toBe(0);
    await wrongPassword(admin.email);
    expect(await isOpen()).toBe(1);
    await db.rateLimit.deleteMany({ where: { key: adminSignInCounterKey } });
    await db.shopAlert.deleteMany({ where: { kind: "admin_sign_in" } });
  });

  it("accepts each backup code once", async () => {
    const admin = await adminWith2FA();
    const code = admin.backupCodes[0]!;

    const first = await passwordStep(admin.email);
    await auth.api.verifyBackupCode({
      body: { code },
      headers: requestHeaders({ cookie: first }),
    });

    const second = await passwordStep(admin.email);
    const reused = await errorOf(
      auth.api.verifyBackupCode({ body: { code }, headers: requestHeaders({ cookie: second }) }),
    );
    expect(reused.status).toBeGreaterThanOrEqual(400);
  });

  it("still asks for the code after a password reset", async () => {
    const admin = await adminWith2FA();
    await auth.api.requestPasswordReset({
      body: { email: admin.email, redirectTo: "/nowe-haslo" },
      headers: requestHeaders(),
    });
    const token = new URL(sent.reset.at(-1)!.url).pathname.split("/").at(-1)!;
    await auth.api.resetPassword({
      body: { token, newPassword: "Reset-admin-password-2" },
      headers: requestHeaders(),
    });

    await passwordStep(admin.email, "Reset-admin-password-2");
    await expect(db.session.count({ where: { userId: admin.userId } })).resolves.toBe(0);
    await expect(db.user.findUniqueOrThrow({ where: { id: admin.userId } })).resolves.toMatchObject(
      { twoFactorEnabled: true },
    );
  });
});
