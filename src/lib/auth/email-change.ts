import { authEmails } from "@/lib/auth/emails";
import { db } from "@/lib/db";

// E-mail change (stage 8b-2). Better Auth runs the flow: a link to the current address
// (change-email-confirmation), then a link to the new one (change-email-verification), which
// updates the user. These helpers add the shop's rules around it.

type ChangeToken = { email: string; updateTo?: string; requestType?: string };

// Reads the payload of a verify-email token. Called only after Better Auth has verified the
// signature and answered with success, so the claims are trusted at that point.
export function readChangeEmailToken(token: unknown): ChangeToken | null {
  if (typeof token !== "string") return null;
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ChangeToken;
    return typeof claims.email === "string" ? claims : null;
  } catch {
    return null;
  }
}

// After the new address is confirmed: every other session ends, and the old address learns about
// the change (in case someone else did it).
export async function finishEmailChange({
  oldEmail,
  newEmail,
  keepSessionToken,
}: {
  oldEmail: string;
  newEmail: string;
  keepSessionToken: string | null;
}): Promise<void> {
  const user = await db.user.findUnique({ where: { email: newEmail }, select: { id: true } });
  if (!user) return;
  await db.session.deleteMany({
    where: { userId: user.id, ...(keepSessionToken ? { token: { not: keepSessionToken } } : {}) },
  });
  await authEmails.emailChanged(oldEmail, newEmail).catch(() => undefined);
}
