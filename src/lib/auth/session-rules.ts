import { Role } from "@/generated/prisma/enums";

// Rules that decide what a session may open (docs/SECURITY.md, sections 2 and 3). Pure, so the
// proxy, the guards and the tests share them.

// An admin session lasts 8 hours from sign-in, however often it is refreshed.
export const adminSessionMaxAgeMs = 8 * 60 * 60 * 1000;

export const adminSecurityPath = "/admin/zabezpieczenia";
export const signInPath = "/logowanie";
// Where the link that confirms an e-mail ends.
export const verifiedSignInPath = `${signInPath}?zweryfikowano=1`;

export type SessionFacts = {
  role: string | null | undefined;
  twoFactorEnabled: boolean | null | undefined;
  sessionCreatedAt: Date;
};

export type AdminAccess = "allowed" | "not_admin" | "expired" | "needs_2fa";

export function adminAccess(
  facts: SessionFacts | null,
  path: string,
  now = new Date(),
): AdminAccess {
  if (!facts || facts.role !== Role.ADMIN) return "not_admin";
  if (now.getTime() - facts.sessionCreatedAt.getTime() > adminSessionMaxAgeMs) return "expired";
  // Until 2FA is on, the admin reaches only the page that turns it on.
  if (!facts.twoFactorEnabled && path !== adminSecurityPath) return "needs_2fa";
  return "allowed";
}

// Where to send a signed-out visitor, keeping only a local path as the return address.
export function signInRedirect(path: string): string {
  const safe = path.startsWith("/") && !path.startsWith("//") ? path : "/konto";
  return `${signInPath}?next=${encodeURIComponent(safe)}`;
}

export function isSafeNextPath(next: string | null | undefined): next is string {
  return (
    typeof next === "string" &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/\\")
  );
}
