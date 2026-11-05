import "dotenv/config";
import { Client } from "pg";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "./database-url";

// Every e2e request reaches the app from one address (the HTTPS proxy), so the per-IP sign-up and
// sign-in limits would stop the suite after a few accounts. Tests that create accounts start from
// clean auth counters, the same way global-setup clears them once per run.
export async function resetAuthRateLimits(): Promise<void> {
  const databaseUrl = e2eDatabaseUrl();
  assertSafeE2eDatabase(databaseUrl);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(`DELETE FROM "RateLimit" WHERE "key" LIKE 'auth:%'`);
  } finally {
    await client.end();
  }
}
