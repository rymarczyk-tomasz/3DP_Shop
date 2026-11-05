import { beforeAll, describe, expect, it } from "vitest";
import { decryptSecret, emailHmac, encryptSecret, hmacSha256, safeEqual } from "@/lib/crypto";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = "unit-test-encryption-key-at-least-32-chars";
});

describe("encryptSecret", () => {
  it("round-trips and uses a fresh IV every time", () => {
    const first = encryptSecret("sekret ąę");
    const second = encryptSecret("sekret ąę");
    expect(first).not.toBe(second);
    expect(decryptSecret(first)).toBe("sekret ąę");
  });

  it("returns null for a changed ciphertext, a wrong key or garbage", () => {
    const sealed = encryptSecret("value");
    const [prefix, iv, tag, ciphertext] = sealed.split(".");
    const flipped = Buffer.from(ciphertext!, "base64url");
    flipped[0] = flipped[0]! ^ 1;
    expect(decryptSecret([prefix, iv, tag, flipped.toString("base64url")].join("."))).toBeNull();
    expect(decryptSecret("v2.a.b.c")).toBeNull();
    expect(decryptSecret("not sealed")).toBeNull();

    const original = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = "another-unit-test-key-of-at-least-32-chars";
    expect(decryptSecret(sealed)).toBeNull();
    process.env.ENCRYPTION_KEY = original;
  });

  it("keeps the cipher key apart from the HMAC key", () => {
    expect(encryptSecret("x")).not.toContain(hmacSha256("x"));
  });
});

describe("safeEqual", () => {
  it("compares strings of any length", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
});

describe("emailHmac", () => {
  it("normalises the address and ignores ENCRYPTION_KEY rotation when the identity key is set", () => {
    process.env.IDENTITY_HMAC_KEY = "unit-test-identity-hmac-key-of-32-chars";
    const before = emailHmac(" Jan@Example.com ");
    expect(before).toBe(emailHmac("jan@example.com"));

    const original = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = "another-unit-test-key-of-at-least-32-chars";
    expect(emailHmac("jan@example.com")).toBe(before);
    process.env.ENCRYPTION_KEY = original;
    delete process.env.IDENTITY_HMAC_KEY;
  });

  it("never equals the plain HMAC used for IP addresses", () => {
    expect(emailHmac("jan@example.com")).not.toBe(hmacSha256("jan@example.com"));
  });
});
