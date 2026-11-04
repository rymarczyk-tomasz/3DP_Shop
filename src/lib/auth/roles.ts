import { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export const credentialProviderId = "credential";

async function grantInTransaction(client: Prisma.TransactionClient, userId: string) {
  const user = await client.user.findUniqueOrThrow({
    where: { id: userId },
    select: { role: true },
  });
  // Always: an admin signs in only with e-mail, password and 2FA (docs/SECURITY.md, section 2).
  await client.account.deleteMany({
    where: { userId, providerId: { not: credentialProviderId } },
  });
  if (user.role !== Role.ADMIN) {
    await client.user.update({ where: { id: userId }, data: { role: Role.ADMIN } });
    // A promoted customer signs in again, so the admin rules apply from the first admin session.
    await client.session.deleteMany({ where: { userId } });
  }
}

// Grants ADMIN and removes the account's social logins in one transaction. Running it for an
// existing admin (a repeated seed) keeps the sessions.
export async function grantAdminRole(userId: string, client?: Prisma.TransactionClient) {
  if (client) {
    await grantInTransaction(client, userId);
    return;
  }
  await db.$transaction((tx) => grantInTransaction(tx, userId));
}
