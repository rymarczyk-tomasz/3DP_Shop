import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { readAnalyticsConfig } from "@/lib/analytics/config";
import { auth } from "@/lib/auth";
import {
  adminAccess,
  adminSecurityPath,
  adminSessionMaxAgeMs,
  signInRedirect,
} from "@/lib/auth/session-rules";
import { readP24Config } from "@/lib/integrations/p24/config";
import { contentSecurityPolicy, needsNonce } from "@/lib/security/csp";
import { offersPickupMap } from "@/lib/shipping/registry";
import {
  closedShopAnswer,
  closedShopHeader,
  closedShopPath,
  previewCookie,
  previewParam,
} from "@/lib/shop-closed";
import { findClosedKey } from "@/lib/shop-closed-store";

const cspHeader = "content-security-policy";

const isUnder = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

// Every page gets a Content-Security-Policy, and the account and the panel are checked before they
// render.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isUnder(pathname, "/api")) return (await refusal(request)) ?? NextResponse.next();

  const nonce = needsNonce(pathname) ? randomBytes(16).toString("base64") : null;
  const policy = contentSecurityPolicy({
    nonce,
    analytics: readAnalyticsConfig(),
    pickupMap: offersPickupMap(),
    paymentOrigin: readP24Config()?.baseUrl ?? null,
    isDevelopment: process.env.NODE_ENV === "development",
  });
  // Next.js reads the nonce for its own scripts from the policy in the request. One that a visitor
  // sends is dropped, so it can never get into a cached page.
  const headers = new Headers(request.headers);
  headers.delete(cspHeader);
  headers.delete(`${cspHeader}-report-only`);
  headers.delete(closedShopHeader);
  if (nonce) headers.set(cspHeader, policy);

  const closedKey = await findClosedKey();
  const response =
    (closedKey ? closedShop(request, headers, closedKey) : null) ??
    (await refusal(request, headers)) ??
    NextResponse.next({ request: { headers } });
  response.headers.set(cspHeader, policy);
  if (closedKey) {
    response.headers.set("x-robots-tag", "noindex, nofollow");
    // The admin has just been let into the panel, so the links to the shop work too.
    if (isUnder(pathname, "/admin") && response.headers.has("x-middleware-next")) {
      // Only for as long as a session of the panel lasts.
      const { name, value, options } = previewCookie(closedKey);
      response.cookies.set(name, value, { ...options, maxAge: adminSessionMaxAgeMs / 1000 });
    }
  }
  return response;
}

// Null for a page and a visitor that may see the closed shop.
function closedShop(request: NextRequest, headers: Headers, key: string): NextResponse | null {
  const { pathname, searchParams } = request.nextUrl;
  const cookie = previewCookie(key);
  const answer = closedShopAnswer(key, {
    pathname,
    previewKey: searchParams.get(previewParam),
    cookie: request.cookies.get(cookie.name)?.value,
  });
  if (answer === "open") return null;
  if (answer === "start_preview") {
    // Off the address bar at once.
    const url = new URL(request.url);
    url.searchParams.delete(previewParam);
    const response = NextResponse.redirect(url);
    response.cookies.set(cookie.name, cookie.value, cookie.options);
    return response;
  }
  headers.set(closedShopHeader, "1");
  // 503 tells search engines to come back later instead of remembering this page.
  return NextResponse.rewrite(new URL(closedShopPath, request.url), {
    status: 503,
    headers: { "retry-after": "86400", "cache-control": "no-store" },
    request: { headers },
  });
}

// First layer only (docs/SECURITY.md, section 3): every page, Server Action and Route Handler
// behind these paths checks again with src/lib/auth/session.ts.
async function refusal(request: NextRequest, headers?: Headers): Promise<NextResponse | null> {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isAccount = isUnder(pathname, "/konto");
  if (!isAccount && !isUnder(pathname, "/admin") && !isUnder(pathname, "/api/admin")) return null;
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);

  if (isAccount) {
    if (session) return null;
    return NextResponse.redirect(new URL(signInRedirect(pathname + search), request.url));
  }

  // /admin and /api/admin: the admin role, a session younger than 8 hours and 2FA.
  const access = adminAccess(
    session
      ? {
          role: session.user.role,
          twoFactorEnabled: session.user.twoFactorEnabled,
          sessionCreatedAt: new Date(session.session.createdAt),
        }
      : null,
    pathname,
  );
  if (access === "allowed") return null;
  if (isApi) {
    const status = access === "not_admin" && !session ? 401 : 403;
    return NextResponse.json({ error: access }, { status });
  }
  if (access === "not_admin") {
    if (!session) return NextResponse.redirect(new URL(signInRedirect(pathname), request.url));
    // The panel does not announce itself to customers.
    return NextResponse.rewrite(new URL("/nie-znaleziono", request.url), {
      status: 404,
      request: { headers },
    });
  }
  if (access === "expired") {
    return NextResponse.redirect(new URL(`${signInRedirect(pathname)}&wygasla=1`, request.url));
  }
  return NextResponse.redirect(new URL(adminSecurityPath, request.url));
}

export const config = {
  // Every page, and the API of the panel. Not the other API routes and files, which run no code.
  matcher: ["/((?!api/|_next/|media/|brand/).*)", "/api/admin/:path*"],
};
