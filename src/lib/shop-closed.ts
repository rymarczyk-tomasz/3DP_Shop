import { purposeHmac, safeEqual } from "@/lib/crypto";

// The switch that keeps customers and search engines out, before the opening and in an emergency
// (docs/LAUNCH.md). SHOP_CLOSED_KEY holds a secret while the shop is closed and nothing while it is
// open; the maintenance mode of the panel makes such a secret too (src/lib/shop-closed-store.ts). Whoever opens /?podglad=<the secret>, or signs in to the panel, sees the whole shop. It is
// no security boundary: the API routes, webhooks included, work all the time.

type Env = Record<string, string | undefined>;

export const closedShopPath = "/sklep-zamkniety";
// Set by the proxy on a request it answers with that page, so the page never disagrees with it.
export const closedShopHeader = "x-shop-closed";
export const previewParam = "podglad";
export const minClosedKeyLength = 32;

export const readClosedKey = (env: Env = process.env): string | null =>
  env.SHOP_CLOSED_KEY?.trim() || null;

// The panel with its sign-in, and the pages behind links from e-mails: an order placed before the
// shop was closed still has a customer.
const openRoots = [
  "/admin",
  "/logowanie",
  "/reset-hasla",
  "/nowe-haslo",
  "/zamowienie",
  "/newsletter/potwierdz",
  "/newsletter/wypisz",
  "/opinie/rezygnacja",
  "/favicon.ico",
  "/icon.png",
  "/apple-icon.png",
];

export const isOpenWhenClosed = (pathname: string) =>
  openRoots.some((root) => pathname === root || pathname.startsWith(`${root}/`));

// Like the cart cookie (src/lib/cart/cart-cookie.ts). It holds a hash, so a new key ends the old
// previews and nobody reads the key from a browser.
export function previewCookie(key: string, nodeEnv: string | undefined = process.env.NODE_ENV) {
  const isDevelopment = nodeEnv === "development";
  return {
    name: isDevelopment ? "preview" : "__Host-preview",
    value: purposeHmac("shop-preview", key),
    options: {
      httpOnly: true,
      secure: !isDevelopment,
      sameSite: "lax" as const,
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    },
  };
}

export type ClosedShopAnswer = "open" | "closed" | "start_preview";

export function closedShopAnswer(
  key: string,
  request: { pathname: string; previewKey: string | null; cookie: string | undefined },
): ClosedShopAnswer {
  if (request.previewKey !== null && safeEqual(request.previewKey, key)) return "start_preview";
  if (isOpenWhenClosed(request.pathname)) return "open";
  return request.cookie && safeEqual(request.cookie, previewCookie(key).value) ? "open" : "closed";
}
