import "dotenv/config";
import { Client } from "pg";

// Every project places orders from the same address, so a rerun within the hour would hit the
// per-IP checkout limit. The suite starts from clean counters instead of a weaker limit.
// Plain pg, because Playwright cannot load the generated ESM Prisma client.
export default async function globalSetup(): Promise<void> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `DELETE FROM "RateLimit" WHERE "key" LIKE 'checkout:%' OR "key" LIKE 'payment-retry:%' OR "key" LIKE 'payment-check:%' OR "key" LIKE 'auth:%' OR "key" LIKE 'pickup-points:%' OR "key" LIKE 'account:%'`,
    );
  } finally {
    await client.end();
  }
}
