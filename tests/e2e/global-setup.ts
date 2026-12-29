import "dotenv/config";
import { Client } from "pg";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "./database-url";

// Runs against the e2e database only (scripts/e2e-database.mts), never the development one.
// Every project places orders from the same address, so a rerun within the hour would hit the
// per-IP checkout limit. The suite starts from clean counters instead of a weaker limit. Playwright
// runs this after the web server (and scripts/e2e-database.mts) has started.
// Plain pg, because Playwright cannot load the generated ESM Prisma client.
export default async function globalSetup(): Promise<void> {
  const databaseUrl = e2eDatabaseUrl();
  assertSafeE2eDatabase(databaseUrl);
  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
  } catch (error) {
    if ((error as { code?: string }).code === "3D000") return; // database does not exist yet
    throw error;
  }
  try {
    await client.query(
      `DELETE FROM "RateLimit" WHERE "key" LIKE 'checkout:%' OR "key" LIKE 'payment-retry:%' OR "key" LIKE 'payment-check:%' OR "key" LIKE 'auth:%' OR "key" LIKE 'pickup-points:%' OR "key" LIKE 'account:%' OR "key" LIKE 'inquiries:%'`,
    );
  } catch (error) {
    if ((error as { code?: string }).code !== "42P01") throw error; // tables not migrated yet
  } finally {
    await client.end();
  }
}
