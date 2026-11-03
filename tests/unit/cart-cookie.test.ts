import { describe, expect, it } from "vitest";
import {
  cartCookieConfig,
  cartExpiry,
  createCartToken,
  hashCartToken,
  isCartToken,
} from "@/lib/cart/cart-cookie";

describe("cartCookieConfig", () => {
  it("uses __Host- and Secure in production", () => {
    expect(cartCookieConfig("production")).toEqual({
      name: "__Host-cart",
      options: { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 2_592_000 },
    });
  });

  it.each(["test", "", undefined, "Production", "staging"])(
    "falls back to the production cookie for NODE_ENV=%j",
    (nodeEnv) => {
      const { name, options } = cartCookieConfig(nodeEnv);
      expect(name).toBe("__Host-cart");
      expect(options.secure).toBe(true);
    },
  );

  it("drops Secure only on the development server, for testing over the local network", () => {
    expect(cartCookieConfig("development")).toEqual({
      name: "cart",
      options: { httpOnly: true, secure: false, sameSite: "lax", path: "/", maxAge: 2_592_000 },
    });
  });

  it("keeps the __Host- rules: Secure, path=/ and no Domain", () => {
    const { name, options } = cartCookieConfig("production");
    expect(name.startsWith("__Host-")).toBe(true);
    expect(options).toMatchObject({ secure: true, path: "/" });
    expect(options).not.toHaveProperty("domain");
  });
});

describe("cart tokens", () => {
  it("creates distinct 256-bit tokens that pass validation", () => {
    const first = createCartToken();
    const second = createCartToken();
    expect(first).not.toBe(second);
    expect(Buffer.from(first, "base64url")).toHaveLength(32);
    expect(isCartToken(first)).toBe(true);
  });

  it.each([undefined, "", "short", `${"a".repeat(42)}=`, "a".repeat(44), "ä".repeat(43)])(
    "rejects %j",
    (value) => {
      expect(isCartToken(value)).toBe(false);
    },
  );

  it("hashes a token to SHA-256 hex", () => {
    expect(hashCartToken("token")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashCartToken("token")).toBe(hashCartToken("token"));
  });

  it("expires a cart 30 days after the last change", () => {
    expect(cartExpiry(new Date(Date.UTC(2026, 10, 1))).toISOString()).toBe(
      "2026-12-01T00:00:00.000Z",
    );
  });
});
