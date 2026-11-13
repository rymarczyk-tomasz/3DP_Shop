import { authEmails } from "@/lib/auth/emails";
import { db } from "@/lib/db";

// E-mail change (stage 8b-2). Better Auth runs the flow: a link to the current address
// (change-email-confirmation), then a link to the new one (change-email-verification), which
// updates the user. These helpers add the shop's rules around it.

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
  // The change really happened: the new address has the account and the old one has none.
  const [user, previous] = await Promise.all([
    db.user.findUnique({ where: { email: newEmail }, select: { id: true } }),
    db.user.findUnique({ where: { email: oldEmail }, select: { id: true } }),
  ]);
  if (!user || previous) return;
  await db.session.deleteMany({
    where: { userId: user.id, ...(keepSessionToken ? { token: { not: keepSessionToken } } : {}) },
  });
  await authEmails.emailChanged(oldEmail, newEmail).catch(() => undefined);
}
