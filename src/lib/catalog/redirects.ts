import type { Prisma } from "@/generated/prisma/client";

// A page moved to a new address. Every older address leads straight to the new one, so there are
// no chains, and the new address leads nowhere itself, so there are no loops.
export async function movePath(
  tx: Prisma.TransactionClient,
  fromPath: string,
  toPath: string,
): Promise<void> {
  if (fromPath === toPath) return;
  // Set when a page returns to an address it had before.
  await tx.redirect.deleteMany({ where: { fromPath: toPath } });
  await tx.redirect.updateMany({ where: { toPath: fromPath }, data: { toPath } });
  await tx.redirect.upsert({
    where: { fromPath },
    create: { fromPath, toPath },
    update: { toPath },
  });
}
