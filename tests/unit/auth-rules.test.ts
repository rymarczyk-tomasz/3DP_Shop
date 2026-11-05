import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Only the keys and rules are checked here; counting needs the database (integration tests).
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimits: vi.fn() }));

import { hashBackupCode, hashBackupCodeList, readStoredBackupCodes } from "@/lib/auth/backup-codes";
import {
  deviceCookieConfig,
  hashDeviceId,
  isDeviceId,
  createDeviceId,
} from "@/lib/auth/device-cookie";
import { deviceLabel } from "@/lib/auth/device-label";
import { isGoogleSignInEnabled } from "@/lib/auth/google";
import { checkPasswordLeak, isSuffixListed, sha1Parts } from "@/lib/auth/password-check";
import { authRateChecks, authRateRules } from "@/lib/auth/rate-limits";
import {
  adminAccess,
  adminSecurityPath,
  adminSessionMaxAgeMs,
  isSafeNextPath,
  signInRedirect,
} from "@/lib/auth/session-rules";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = "unit-test-encryption-key-at-least-32-chars";
});

afterEach(() => vi.restoreAllMocks());

describe("password leak check (Have I Been Pwned)", () => {
  // SHA-1 of "password" is 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8.
  it("sends only the first five characters of the hash", async () => {
    const urls: string[] = [];
    const fetchFn = async (url: string) => {
      urls.push(url);
      return new Response("1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493\r\nABCDEF:0");
    };
    await expect(checkPasswordLeak("password", fetchFn)).resolves.toBe("compromised");
    expect(urls).toEqual(["https://api.pwnedpasswords.com/range/5BAA6"]);
    expect(urls[0]).not.toContain("1E4C9B93");
  });

  it("accepts a password that is not listed and ignores padding lines", async () => {
    const { suffix } = sha1Parts("a-very-unusual-password-123");
    expect(isSuffixListed(`${suffix}:0\r\nFFFF:12`, suffix)).toBe(false);
    await expect(
      checkPasswordLeak("a-very-unusual-password-123", async () => new Response("FFFF:12")),
    ).resolves.toBe("ok");
  });

  it("fails open, logging without data, when the service errors or is down", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(
      checkPasswordLeak("password", async () => new Response("", { status: 503 })),
    ).resolves.toBe("unchecked");
    await expect(
      checkPasswordLeak("password", async () => {
        throw new DOMException("timed out", "TimeoutError");
      }),
    ).resolves.toBe("unchecked");
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain("password");
    expect(logged).not.toContain("5BAA6");
  });
});

describe("device label", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      "Safari na iPhonie",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0",
      "Edge na Windowsie",
    ],
    [
      "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36",
      "Chrome na Androidzie",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5; rv:131.0) Gecko/20100101 Firefox/131.0",
      "Firefox na Macu",
    ],
  ])("describes %s coarsely", (userAgent, label) => {
    expect(deviceLabel(userAgent)).toBe(label);
  });

  it("keeps nothing of an unknown User-Agent", () => {
    expect(deviceLabel("curl/8.0")).toBeNull();
    expect(deviceLabel(null)).toBeNull();
  });
});

describe("device cookie", () => {
  it("is httpOnly with the __Host- prefix outside the development server", () => {
    expect(deviceCookieConfig("production")).toMatchObject({
      name: "__Host-device",
      options: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
    });
    expect(deviceCookieConfig("development")).toMatchObject({
      name: "device",
      options: { secure: false },
    });
  });

  it("stores only a keyed hash of a random id", () => {
    const id = createDeviceId();
    expect(isDeviceId(id)).toBe(true);
    expect(isDeviceId("short")).toBe(false);
    expect(hashDeviceId(id)).not.toContain(id);
    expect(hashDeviceId(id)).toBe(hashDeviceId(id));
  });
});

describe("backup codes", () => {
  it("turns the list into keyed hashes that match the typed code", async () => {
    const stored = await hashBackupCodeList(JSON.stringify(["abcde-12345", "fghij-67890"]));
    expect(stored).not.toContain("abcde-12345");
    const hashes = JSON.parse(await readStoredBackupCodes(stored)) as string[];
    expect(hashes).toContain(hashBackupCode(" abcde-12345 "));
    expect(hashes).not.toContain(hashBackupCode("abcde-12346"));
  });

  it("refuses anything but a list of codes", async () => {
    await expect(hashBackupCodeList(JSON.stringify({ code: "x" }))).rejects.toThrow();
  });
});

describe("admin access rules", () => {
  const now = new Date("2026-11-05T12:00:00Z");
  const admin = {
    role: "ADMIN",
    twoFactorEnabled: true,
    sessionCreatedAt: new Date(now.getTime() - 60_000),
  };

  it("lets a fresh admin session with 2FA in", () => {
    expect(adminAccess(admin, "/admin", now)).toBe("allowed");
  });

  it("closes the panel to customers and signed-out visitors", () => {
    expect(adminAccess({ ...admin, role: "CUSTOMER" }, "/admin", now)).toBe("not_admin");
    expect(adminAccess(null, "/admin", now)).toBe("not_admin");
  });

  it("ends an admin session after 8 hours, however often it was refreshed", () => {
    const old = { ...admin, sessionCreatedAt: new Date(now.getTime() - adminSessionMaxAgeMs - 1) };
    expect(adminAccess(old, "/admin", now)).toBe("expired");
  });

  it("opens only the 2FA setup until 2FA is on", () => {
    const without2FA = { ...admin, twoFactorEnabled: false };
    expect(adminAccess(without2FA, "/admin", now)).toBe("needs_2fa");
    expect(adminAccess(without2FA, "/api/admin/orders", now)).toBe("needs_2fa");
    expect(adminAccess(without2FA, adminSecurityPath, now)).toBe("allowed");
  });

  it("keeps the return address local", () => {
    expect(signInRedirect("/konto/zamowienia")).toBe("/logowanie?next=%2Fkonto%2Fzamowienia");
    expect(signInRedirect("//evil.example")).toBe("/logowanie?next=%2Fkonto");
    expect(isSafeNextPath("/admin")).toBe(true);
    expect(isSafeNextPath("https://evil.example")).toBe(false);
    expect(isSafeNextPath("/\\evil.example")).toBe(false);
  });
});

describe("auth rate limits", () => {
  it("limits sign-in per account and per IP without plain e-mails or IPs in the keys", () => {
    const checks = authRateChecks("/sign-in/email", {
      email: "Jan.Kowalski@example.com",
      ip: "203.0.113.7",
    });
    expect(checks?.map((check) => check.rule)).toEqual([
      authRateRules.signInAccount,
      authRateRules.signInIp,
    ]);
    const keys = checks!.map((check) => check.key).join(" ");
    expect(keys).not.toContain("kowalski");
    expect(keys).not.toContain("203.0.113.7");
    // The same account in another case shares the counter.
    expect(authRateChecks("/sign-in/email", { email: "jan.kowalski@example.com" })?.[0]?.key).toBe(
      checks![0]!.key,
    );
  });

  it("uses 5 attempts per account in 15 minutes for sign-in", () => {
    expect(authRateRules.signInAccount).toEqual({ limit: 5, windowMs: 15 * 60 * 1000 });
  });

  // Every endpoint the shop's Better Auth exposes (listed from auth.api, 5.11.2026).
  const endpoints = [
    "/account-info",
    "/callback/:id",
    "/change-password",
    "/link-social",
    "/list-accounts",
    "/list-sessions",
    "/request-password-reset",
    "/reset-password",
    "/reset-password/:token",
    "/revoke-other-sessions",
    "/revoke-session",
    "/revoke-sessions",
    "/send-verification-email",
    "/sign-in/email",
    "/sign-in/social",
    "/sign-out",
    "/sign-up/email",
    "/two-factor/disable",
    "/two-factor/enable",
    "/two-factor/generate-backup-codes",
    "/two-factor/get-totp-uri",
    "/two-factor/verify-backup-code",
    "/two-factor/verify-totp",
    "/unlink-account",
    "/update-session",
    "/update-user",
    "/verify-email",
    "/verify-password",
  ];

  it.each(endpoints)("limits %s per IP", (path) => {
    const checks = authRateChecks(path, { email: "a@example.com", ip: "203.0.113.7" }) ?? [];
    expect(checks.some((check) => check.key.includes(":ip:"))).toBe(true);
  });

  it.each([
    ["/sign-in/social", authRateRules.oauthIp],
    ["/callback/:id", authRateRules.oauthIp],
    ["/verify-email", authRateRules.tokenIp],
    ["/reset-password", authRateRules.tokenIp],
    ["/two-factor/verify-backup-code", authRateRules.twoFactorIp],
    ["/verify-password", authRateRules.passwordIp],
    ["/two-factor/enable", authRateRules.passwordIp],
  ])("gives %s its own rule", (path, rule) => {
    expect(authRateChecks(path, { ip: "203.0.113.7" })?.[0]?.rule).toEqual(rule);
  });

  it("leaves only the session check and the status pages without a limit", () => {
    for (const path of ["/get-session", "/ok", "/error"]) {
      expect(authRateChecks(path, { ip: "203.0.113.7" })).toBeNull();
    }
  });
});

describe("Google sign-in switch", () => {
  it("needs both keys", () => {
    expect(isGoogleSignInEnabled({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" })).toBe(
      true,
    );
    expect(isGoogleSignInEnabled({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: " " })).toBe(
      false,
    );
  });
});
