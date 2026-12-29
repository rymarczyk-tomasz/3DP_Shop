import type { Prisma } from "@/generated/prisma/client";

// Every change of any article runs one after another, because their addresses depend on each
// other. Taken before any row lock.
export async function lockArticles(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('articles', 0))`;
}
