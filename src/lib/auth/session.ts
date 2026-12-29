import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth, type AuthSession } from "@/lib/auth";
import {
  adminAccess,
  adminSecurityPath,
  signInRedirect,
  type AdminAccess,
} from "@/lib/auth/session-rules";

// Guards for pages, Server Actions and Route Handlers. proxy.ts is only the first layer; every
// server entry point calls one of these (docs/SECURITY.md, section 3).

export async function getSession(requestHeaders?: Headers): Promise<AuthSession | null> {
  // Outside the try: in a build headers() stops the prerendering by throwing. Swallowed, a page
  // such as /rejestracja went on without a session and asked the database, which a build has not.
  const sentHeaders = requestHeaders ?? (await headers());
  try {
    // Server Components cannot write cookies, so the server never refreshes the session here;
    // the header's session check in the browser (/api/auth/get-session) does.
    return await auth.api.getSession({
      headers: sentHeaders,
      query: { disableRefresh: true },
    });
  } catch {
    return null;
  }
}

export async function requireUser(returnTo = "/konto"): Promise<AuthSession> {
  const session = await getSession();
  if (!session) redirect(signInRedirect(returnTo));
  return session;
}

function factsOf(session: AuthSession) {
  return {
    role: session.user.role,
    twoFactorEnabled: session.user.twoFactorEnabled,
    sessionCreatedAt: new Date(session.session.createdAt),
  };
}

export async function checkAdmin(
  path: string,
  requestHeaders?: Headers,
): Promise<{ access: AdminAccess; session: AuthSession | null }> {
  const session = await getSession(requestHeaders);
  const access = adminAccess(session ? factsOf(session) : null, path);
  if (access === "expired" && session) {
    // Past 8 hours the session is ended for good, not only refused.
    await auth.api
      .revokeSession({
        headers: requestHeaders ?? (await headers()),
        body: { token: session.session.token },
      })
      .catch(() => undefined);
  }
  return { access, session };
}

// For admin pages. A non-admin gets a 404, so the panel does not announce itself.
export async function requireAdmin(path: string): Promise<AuthSession> {
  const { access, session } = await checkAdmin(path);
  if (access === "not_admin") {
    if (!session) redirect(signInRedirect(path));
    notFound();
  }
  if (access === "expired") redirect(`${signInRedirect(path)}&wygasla=1`);
  if (access === "needs_2fa") redirect(adminSecurityPath);
  return session as AuthSession;
}

// For Server Actions and Route Handlers of the panel: no redirects, only an answer.
export async function authorizeAdmin(path: string, requestHeaders?: Headers) {
  const { access, session } = await checkAdmin(path, requestHeaders);
  return access === "allowed" && session
    ? { ok: true as const, session }
    : { ok: false as const, access };
}
