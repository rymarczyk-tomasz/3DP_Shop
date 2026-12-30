import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: async () => session.value } } }));

import { proxy } from "@/proxy";
import { isOpenWhenClosed, previewCookie } from "@/lib/shop-closed";

const key = "k".repeat(32);
const site = "https://shop.example";
const ask = (path: string, cookie = "") =>
  proxy(new NextRequest(`${site}${path}`, { headers: cookie ? { cookie } : {} }));
const cookieFor = (value: string) => {
  const cookie = previewCookie(value);
  return `${cookie.name}=${cookie.value}`;
};

beforeEach(() => {
  vi.stubEnv("ENCRYPTION_KEY", "unit-test-encryption-key-at-least-32-chars");
  vi.stubEnv("SHOP_CLOSED_KEY", key);
  session.value = null;
});
afterEach(() => vi.unstubAllEnvs());

describe("a closed shop", () => {
  it.each(["/", "/produkt/x", "/koszyk", "/kasa", "/konto", "/robots.txt", "/administrator"])(
    "answers 503 on %s",
    async (path) => {
      const response = await ask(path);
      expect(response.status).toBe(503);
      expect(response.headers.get("x-middleware-rewrite")).toBe(`${site}/sklep-zamkniety`);
      expect(response.headers.get("retry-after")).toBe("86400");
      expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
    },
  );

  it("keeps the sign-in and the links from e-mails open", async () => {
    for (const path of ["/logowanie", "/logowanie/weryfikacja", "/zamowienie/abc"]) {
      expect((await ask(path)).status).toBe(200);
    }
    expect(isOpenWhenClosed("/zamowienia")).toBe(false);
    expect(isOpenWhenClosed("/newsletter")).toBe(false);
  });

  it("lets in whoever has the key, which leaves the address at once", async () => {
    const response = await ask(`/sklep?podglad=${key}&strona=2`);
    expect(response.headers.get("location")).toBe(`${site}/sklep?strona=2`);
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain(key);
    expect((await ask("/sklep", cookie.split(";")[0])).status).toBe(200);
  });

  it("refuses a wrong key and the preview of an older one", async () => {
    expect((await ask(`/?podglad=${"x".repeat(32)}`)).status).toBe(503);
    expect((await ask("/?podglad=")).status).toBe(503);
    expect((await ask("/", cookieFor("o".repeat(32)))).status).toBe(503);
  });

  it("shows the shop to an admin who has been let into the panel, and to nobody else", async () => {
    expect((await ask("/admin")).headers.get("set-cookie")).toBeNull();
    session.value = {
      user: { role: "ADMIN", twoFactorEnabled: true },
      session: { createdAt: new Date() },
    };
    const response = await ask("/admin");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain(cookieFor(key));
    // Eight hours, like the session, and not the 30 days of a link.
    expect(response.headers.get("set-cookie")).toContain("Max-Age=28800");
  });
});

describe("an open shop", () => {
  it("has no such page state", async () => {
    vi.stubEnv("SHOP_CLOSED_KEY", " ");
    const response = await ask("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-robots-tag")).toBeNull();
  });
});
