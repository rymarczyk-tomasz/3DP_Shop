import { PrismaPg } from "@prisma/adapter-pg";
// Relative because the Better Auth CLI loads this file and does not resolve the @ alias.
import { PrismaClient, type Prisma } from "../generated/prisma/client";

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  const adapter = new PrismaPg({ connectionString, connectionTimeoutMillis: 5_000 });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

// The shared client or the one inside a $transaction callback.
export type DbClient = PrismaClient | Prisma.TransactionClient;
