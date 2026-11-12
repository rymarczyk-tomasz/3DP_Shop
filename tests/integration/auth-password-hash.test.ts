import { hashPassword as betterAuthScrypt } from "better-auth/crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "@/lib/auth";
import * as passwordCheck from "@/lib/auth/password-check";
import { grantAdminRole } from "@/lib/auth/roles";
import { db } from "@/lib/db";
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
  totpFromUri,
} from "./helpers/auth";

// The real argon2 runs; the wrapper only counts which path hashed and which verified.
const calls = vi.hoisted(() => ({ hash: 0, verify: 0 }));
vi.mock("@node-rs/argon2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@node-rs/argon2")>();
  return {
    ...actual,
    hash: (...args: Parameters<typeof actual.hash>) => {
      calls.hash += 1;
      return actual.hash(...args);
    },
    verify: (...args: Parameters<typeof actual.verify>) => {
      calls.verify += 1;
      return actual.verify(...args);
    },
  };
});

const domain = "auth-hash.example.com";
const password = "Hashing-password-long-1";
let counter = 0;
let sent: ReturnType<typeof captureAuthEmails>;

beforeAll(() => removeUsers(`@${domain}`));
afterAll(() => removeUsers(`@${domain}`));

beforeEach(async () => {
  vi.restoreAllMocks();
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  calls.hash = 0;
  calls.verify = 0;
});

async function verifiedCustomer() {
  const email = `hash.${++counter}.${Date.now()}@${domain}`;
  await signUp(email, password);
  await openLink(sent.verify.find((mail) => mail.to === email)!.url);
  return email;
}

const storedHash = async (email: string) =>
  (
    await db.account.findFirstOrThrow({
      where: { providerId: "credential", user: { email } },
      select: { password: true },
    })
  ).password ?? "";

// Puts back the pre-8a format: Better Auth's own scrypt.
async function setLegacyHash(email: string, pass = password) {
  await db.account.updateMany({
    where: { providerId: "credential", user: { email } },
    data: { password: await betterAuthScrypt(pass) },
  });
}

describe("argon2id password hashes", () => {
  it("stores a new account's password as argon2id with the OWASP parameters", async () => {
    const email = await verifiedCustomer();
    expect(await storedHash(email)).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it("replaces an old scrypt hash at the next correct sign-in", async () => {
    const email = await verifiedCustomer();
    await setLegacyHash(email);

    await signIn(email, password);

    expect(await storedHash(email)).toMatch(/^\$argon2id\$/);
    await expect(signIn(email, password)).resolves.toBeDefined();
  });

  it("keeps the old hash after a wrong password", async () => {
    const email = await verifiedCustomer();
    await setLegacyHash(email);
    const before = await storedHash(email);

    await expect(errorOf(signIn(email, "Wrong-password-123"))).resolves.toMatchObject({
      status: 401,
    });
    expect(await storedHash(email)).toBe(before);
  });

  it("upgrades an admin's hash already at the password step of 2FA", async () => {
    const email = await verifiedCustomer();
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await grantAdminRole(user.id);
    const { cookie } = await signIn(email, password);
    const enabled = await auth.api.enableTwoFactor({
      body: { password },
      headers: requestHeaders({ cookie }),
    });
    if (enabled.method !== "totp") throw new Error("Expected a TOTP setup");
    await auth.api.verifyTOTP({
      body: { code: totpFromUri(enabled.totpURI) },
      headers: requestHeaders({ cookie }),
    });
    await setLegacyHash(email);

    const step = await signIn(email, password);

    expect(step.response).toMatchObject({ twoFactorRedirect: true });
    expect(await storedHash(email)).toMatch(/^\$argon2id\$/);
  });

  it("hashes the typed password for an unknown e-mail, as a real account would cost", async () => {
    await expect(
      errorOf(signIn(`nobody.${Date.now()}@${domain}`, password)),
    ).resolves.toMatchObject({ status: 401 });
    expect(calls.hash).toBe(1);

    const email = await verifiedCustomer();
    calls.hash = 0;
    calls.verify = 0;
    await errorOf(signIn(email, "Wrong-password-123"));
    expect(calls).toEqual({ hash: 0, verify: 1 });
  });
});

describe("auth endpoints", () => {
  // /change-email is on since stage 8b-2; accounts are deleted by the panel, not Better Auth.
  it.each(["/two-factor/send-otp", "/delete-user", "/delete-user/callback", "/refresh-token"])(
    "does not expose %s",
    async (path) => {
      const response = await auth.handler(
        new Request(`${origin}/api/auth${path}`, {
          method: "POST",
          headers: requestHeaders(),
          body: "{}",
        }),
      );
      expect(response.status).toBe(404);
    },
  );

  it("limits the OAuth callback per IP", async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 31; attempt += 1) {
      const response = await auth.handler(
        new Request(`${origin}/api/auth/callback/google?code=x&state=y`, {
          headers: requestHeaders({ ip }),
        }),
      );
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 30)).not.toContain(429);
    expect(statuses.at(-1)).toBe(429);
  });
});
