import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  confirmationToken,
  readConfirmationToken,
  readUnsubscribeToken,
  unsubscribeToken,
  unsubscribeUrl,
} from "@/lib/newsletter/links";
import { newsletterTokenSchema } from "@/lib/validation/newsletter";

const account = { kind: "account", userId: "abcDEF123_-" } as const;
const guest = { kind: "guest", emailHmac: "0a".repeat(32) } as const;

beforeEach(() => {
  vi.stubEnv("ENCRYPTION_KEY", "unit-test-encryption-key-at-least-32-chars");
  vi.stubEnv("IDENTITY_HMAC_KEY", "unit-test-identity-hmac-key-of-32-chars");
});
afterEach(() => vi.unstubAllEnvs());

describe("the unsubscribe link", () => {
  it.each([account, guest])("leads back to the $kind, always with the same token", (subscriber) => {
    const token = unsubscribeToken(subscriber);
    expect(readUnsubscribeToken(token)).toEqual(subscriber);
    expect(unsubscribeToken(subscriber)).toBe(token);
    expect(newsletterTokenSchema.safeParse(token).success).toBe(true);
    // One segment of the address, as it stands.
    expect(encodeURIComponent(token)).toBe(token);
    expect(unsubscribeUrl(subscriber)).toMatch(/\/newsletter\/wypisz\/[^/]+$/);
  });

  it("still works after ENCRYPTION_KEY changes, and not after the identity key does", () => {
    const token = unsubscribeToken(guest);
    vi.stubEnv("ENCRYPTION_KEY", "another-unit-test-key-of-at-least-32-chars");
    expect(readUnsubscribeToken(token)).toEqual(guest);
    vi.stubEnv("IDENTITY_HMAC_KEY", "another-identity-key-of-at-least-32-chars");
    expect(readUnsubscribeToken(token)).toBeNull();
  });

  it("shows neither the account nor the pseudonym", () => {
    for (const [subscriber, id] of [
      [account, account.userId],
      [guest, guest.emailHmac],
    ] as const) {
      const token = unsubscribeToken(subscriber);
      expect(token).not.toContain(id);
      expect(Buffer.from(token, "base64url").toString("latin1")).not.toContain(id);
    }
  });

  it("is refused when any part of it is changed", () => {
    const token = unsubscribeToken(account);
    const bytes = Buffer.from(token, "base64url");
    for (const position of [0, 12, 28, bytes.length - 1]) {
      const changed = Buffer.from(bytes);
      changed[position]! ^= 1;
      expect(readUnsubscribeToken(changed.toString("base64url"))).toBeNull();
    }
    for (const input of [token.slice(0, -4), `${token}AAAA`, `${token}=`, ` ${token}`, "abc", ""]) {
      expect(readUnsubscribeToken(input)).toBeNull();
    }
  });
});

describe("the confirmation link", () => {
  it("leads back to its row only", () => {
    const id = randomUUID();
    const token = confirmationToken(id);
    expect(readConfirmationToken(token)).toBe(id);
    expect(readConfirmationToken(token.replace(id, randomUUID()))).toBeNull();
    expect(readConfirmationToken(id)).toBeNull();
  });

  it("is not an unsubscribe link, and the other way round", () => {
    expect(readUnsubscribeToken(confirmationToken("k"))).toBeNull();
    expect(readConfirmationToken(unsubscribeToken(account))).toBeNull();
  });
});
