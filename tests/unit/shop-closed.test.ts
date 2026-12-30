import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ value: null as unknown }));
const panel = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: async () => session.value } } }));

vi.mock("@/lib/settings/maintenance", () => ({ fetchMaintenance: panel.fetch }));

import { proxy } from "@/proxy";
import { closedShopHeader, isOpenWhenClosed, previewCookie } from "@/lib/shop-closed";
import { closedKeyCacheMs } from "@/lib/shop-closed-store";

const key = "k".repeat(32);
const site = "https://shop.example";
const ask = (path: string, cookie = "") =>
  proxy(new NextRequest(`${site}${path}`, { headers: cookie ? { cookie } : {} }));
let start = Date.now();
const cookieFor = (value: string) => {
  const cookie = previewCookie(value);
  return `${cookie.name}=${cookie.value}`;
};

beforeEach(() => {
  vi.stubEnv("ENCRYPTION_KEY", "unit-test-encryption-key-at-least-32-chars");
  vi.stubEnv("SHOP_CLOSED_KEY", key);
  session.value = null;
  panel.fetch.mockReset().mockResolvedValue({ previewKey: null, message: null });
  // Every test starts after the answer of the one before has run out.
  vi.useFakeTimers({ toFake: ["Date"], now: (start += 60_000) });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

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
    for (const path of [
      "/logowanie",
      "/logowanie/weryfikacja",
      "/zamowienie/abc",
      "/zamowienie/abc/opinia",
      "/opinie/rezygnacja/abc",
    ]) {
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

describe("the maintenance mode of the panel", () => {
  const closeInPanel = (previewKey: string | null) =>
    panel.fetch.mockResolvedValue({ previewKey, message: null });

  beforeEach(() => vi.stubEnv("SHOP_CLOSED_KEY", ""));

  it("closes the shop to everyone without its key", async () => {
    closeInPanel(key);
    const response = await ask("/produkt/x");
    expect(response.status).toBe(503);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect((await ask("/produkt/x", cookieFor(key))).status).toBe(200);
    expect((await ask("/logowanie")).status).toBe(200);
  });

  it("gives way to the key of the server", async () => {
    vi.stubEnv("SHOP_CLOSED_KEY", "s".repeat(32));
    closeInPanel(key);
    expect((await ask("/", cookieFor(key))).status).toBe(503);
    expect((await ask("/", cookieFor("s".repeat(32)))).status).toBe(200);
  });

  it("asks the database once for a moment and then sees a change", async () => {
    await Promise.all([ask("/"), ask("/sklep")]);
    closeInPanel(key);
    expect((await ask("/")).status).toBe(200);
    expect(panel.fetch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + closedKeyCacheMs);
    expect((await ask("/")).status).toBe(503);
  });

  it("keeps the last answer while the database is away", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    closeInPanel(key);
    await ask("/");
    panel.fetch.mockRejectedValue(new Error("no database"));
    vi.setSystemTime(Date.now() + closedKeyCacheMs);
    expect((await ask("/")).status).toBe(503);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("lets nobody ask for the page of a closed shop", async () => {
    const response = await proxy(
      new NextRequest(`${site}/sklep-zamkniety`, { headers: { [closedShopHeader]: "1" } }),
    );
    expect(response.headers.get(`x-middleware-request-${closedShopHeader}`)).toBeNull();
  });
});
