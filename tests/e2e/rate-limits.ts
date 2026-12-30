import "dotenv/config";
import { Client } from "pg";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "./database-url";

// Every e2e request reaches the app from one address (the HTTPS proxy), so the per-IP limits
// (sign-up and sign-in, 30 orders an hour, return requests) would stop the suite partway. Tests
// that create accounts or place orders start from clean counters, the same way global-setup
// clears them once per run. The limits themselves are covered by the integration tests.
export async function resetAuthRateLimits(): Promise<void> {
  const databaseUrl = e2eDatabaseUrl();
  assertSafeE2eDatabase(databaseUrl);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(
      `DELETE FROM "RateLimit" WHERE "key" LIKE 'auth:%' OR "key" LIKE 'checkout:%' OR "key" LIKE 'returns:%' OR "key" LIKE 'account:%' OR "key" LIKE 'inquiries:%' OR "key" LIKE 'company-lookup:%' OR "key" LIKE 'consent:%' OR "key" LIKE 'order-link:%' OR "key" LIKE 'newsletter:%' OR "key" LIKE 'order-cancel:%' OR "key" LIKE 'cart:%' OR "key" LIKE 'search:%' OR "key" LIKE 'reviews:%'`,
    );
  } finally {
    await client.end();
  }
}
