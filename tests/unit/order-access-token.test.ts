import { beforeAll, describe, expect, it } from "vitest";
import {
  createOrderAccessToken,
  hashOrderAccessToken,
  isOrderAccessToken,
  orderAccessLifetimeDays,
  readOrderAccessToken,
} from "@/lib/orders/access-token";

const now = new Date("2026-11-03T12:00:00Z");

beforeAll(() => {
  process.env.ENCRYPTION_KEY = "unit-test-encryption-key-at-least-32-chars";
});

describe("createOrderAccessToken", () => {
  it("creates a 256-bit token and stores only its hash and ciphertext", () => {
    const access = createOrderAccessToken(now);
    expect(isOrderAccessToken(access.token)).toBe(true);
    expect(Buffer.from(access.token, "base64url")).toHaveLength(32);
    expect(access.tokenHash).toBe(hashOrderAccessToken(access.token));
    expect(access.tokenEncrypted).not.toContain(access.token);
    expect(access.expiresAt.getTime() - now.getTime()).toBe(
      orderAccessLifetimeDays * 24 * 60 * 60 * 1000,
    );
  });

  it("never repeats a token", () => {
    const tokens = new Set(Array.from({ length: 100 }, () => createOrderAccessToken(now).token));
    expect(tokens.size).toBe(100);
  });
});

describe("readOrderAccessToken", () => {
  it("recovers the token for an e-mail link until it expires", () => {
    const access = createOrderAccessToken(now);
    const order = {
      accessTokenEncrypted: access.tokenEncrypted,
      accessTokenExpiresAt: access.expiresAt,
    };
    expect(readOrderAccessToken(order, now)).toBe(access.token);
    expect(readOrderAccessToken(order, access.expiresAt)).toBeNull();
    expect(readOrderAccessToken({ ...order, accessTokenEncrypted: null }, now)).toBeNull();
  });

  it("returns null for a ciphertext that was tampered with", () => {
    const access = createOrderAccessToken(now);
    const parts = access.tokenEncrypted.split(".");
    parts[3] = Buffer.from("x".repeat(43)).toString("base64url");
    expect(
      readOrderAccessToken(
        { accessTokenEncrypted: parts.join("."), accessTokenExpiresAt: access.expiresAt },
        now,
      ),
    ).toBeNull();
  });
});

describe("isOrderAccessToken", () => {
  it.each([
    "",
    "short",
    "a".repeat(42),
    "a".repeat(44),
    `${"a".repeat(42)}=`,
    `${"a".repeat(42)}/`,
  ])("rejects %j", (value) => {
    expect(isOrderAccessToken(value)).toBe(false);
  });
});
