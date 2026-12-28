import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { adminAccess, adminSecurityPath, signInRedirect } from "@/lib/auth/session-rules";

// First layer only (docs/SECURITY.md, section 3): every page, Server Action and Route Handler
// behind these paths checks again with src/lib/auth/session.ts.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);

  if (pathname === "/konto" || pathname.startsWith("/konto/")) {
    if (session) return NextResponse.next();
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
  if (access === "allowed") return NextResponse.next();
  if (isApi) {
    const status = access === "not_admin" && !session ? 401 : 403;
    return NextResponse.json({ error: access }, { status });
  }
  if (access === "not_admin") {
    if (!session)
      return NextResponse.redirect(new URL(signInRedirect(pathname + search), request.url));
    // The panel does not announce itself to customers.
    return NextResponse.rewrite(new URL("/nie-znaleziono", request.url), { status: 404 });
  }
  if (access === "expired") {
    return NextResponse.redirect(
      new URL(`${signInRedirect(pathname + search)}&wygasla=1`, request.url),
    );
  }
  return NextResponse.redirect(new URL(adminSecurityPath, request.url));
}

export const config = {
  matcher: ["/konto/:path*", "/konto", "/admin/:path*", "/admin", "/api/admin/:path*"],
};
