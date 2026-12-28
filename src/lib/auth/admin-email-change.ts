import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { purposeHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import type { SettingsActionRefusal } from "@/lib/types/admin-settings";

// The admin's login (docs/SECURITY.md, section 2). Better Auth's /change-email refuses an admin,
// because its last link signs in without the second factor. Here a link never signs anyone in: it
// only opens a page of the panel, which already needs a session of the same admin with 2FA.

export const adminEmailTokenLifetimeMs = 60 * 60 * 1000;

const identifierPrefix = "admin-email:";

const tokenIdentifier = (token: string) =>
  `${identifierPrefix}${purposeHmac("admin-email-token", token)}`;

const pendingSchema = z.object({
  userId: z.string(),
  oldEmail: z.string(),
  newEmail: z.string(),
});

const refuse = (code: SettingsActionRefusal) => new AdminActionError(code);

const deletePending = (tx: Prisma.TransactionClient, userId: string) =>
  tx.verification.deleteMany({
    where: {
      identifier: { startsWith: identifierPrefix },
      value: { contains: JSON.stringify(userId) },
    },
  });

const lockUser = (tx: Prisma.TransactionClient, userId: string) =>
  tx.$queryRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;

// A one-time token for the link to the new address. An earlier one stops working. Called only
// after the password and the 2FA code (confirmAdmin).
export async function requestAdminEmailChange(
  newEmail: string,
  actor: AuditActor,
  now = new Date(),
): Promise<{ token: string; oldEmail: string }> {
  const userId = actor.actorId;
  const token = randomBytes(32).toString("base64url");
  const oldEmail = await db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.email === newEmail) throw refuse("same_email");
    if (await tx.user.findUnique({ where: { email: newEmail }, select: { id: true } })) {
      throw refuse("email_taken");
    }
    await deletePending(tx, userId);
    await tx.verification.create({
      data: {
        id: randomUUID(),
        identifier: tokenIdentifier(token),
        value: JSON.stringify({ userId, oldEmail: user.email, newEmail }),
        expiresAt: new Date(now.getTime() + adminEmailTokenLifetimeMs),
      },
    });
    // No address in the log: it is personal data.
    await recordAudit(tx, actor, {
      action: "admin_email.request",
      entityType: "User",
      entityId: userId,
    });
    return user.email;
  });
  return { token, oldEmail };
}

// Uses the token up and changes the address, all or nothing. Every other session ends, and so do
// the links already sent to the old address, such as a password reset. `sessionId` is the one the
// admin confirms from.
export async function confirmAdminEmailChange(
  token: string,
  sessionId: string,
  actor: AuditActor,
): Promise<{ oldEmail: string; newEmail: string }> {
  const userId = actor.actorId;
  try {
    return await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const now = new Date();
      // It may have been signed out while this waited for the lock.
      const [session] = await tx.$queryRaw<unknown[]>`
        SELECT 1 FROM "session"
        WHERE "id" = ${sessionId} AND "userId" = ${userId} AND "expiresAt" > ${now} FOR UPDATE`;
      if (!session) throw refuse("invalid_token");
      const row = await tx.verification.findFirst({
        where: { identifier: tokenIdentifier(token), expiresAt: { gt: now } },
      });
      const pending = row && pendingSchema.parse(JSON.parse(row.value));
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      if (
        !pending ||
        pending.userId !== userId ||
        pending.oldEmail !== user.email ||
        user.role !== Role.ADMIN ||
        !user.twoFactorEnabled
      ) {
        throw refuse("invalid_token");
      }
      const { oldEmail, newEmail } = pending;
      await tx.user.update({
        where: { id: userId },
        data: { email: newEmail, emailVerified: true },
      });
      await deletePending(tx, userId);
      // Better Auth keeps the user's id in what a password reset or a half-done sign-in left.
      await tx.verification.deleteMany({ where: { value: userId } });
      await tx.session.deleteMany({ where: { userId, id: { not: sessionId } } });
      await recordAudit(tx, actor, {
        action: "admin_email.change",
        entityType: "User",
        entityId: userId,
      });
      return { oldEmail, newEmail };
    });
  } catch (error) {
    // Someone registered the address in the meantime.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw refuse("email_taken");
    }
    throw error;
  }
}
