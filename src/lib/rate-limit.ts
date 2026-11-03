import { db } from "@/lib/db";

export type RateLimitRule = { limit: number; windowMs: number };

export type RateLimitResult = { allowed: boolean; retryAfterMs: number };

// Fixed window counter in the RateLimit table. One upsert both counts and resets the window, so
// parallel requests cannot slip past the limit. The retention job removes expired rows.
export async function consumeRateLimit(
  key: string,
  { limit, windowMs }: RateLimitRule,
  now = new Date(),
): Promise<RateLimitResult> {
  const resetAt = new Date(now.getTime() + windowMs);
  const [row] = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
    RETURNING "count", "resetAt"`;

  if (!row) {
    throw new Error(`Rate limit upsert returned no row for ${key.split(":")[0]}`);
  }
  return {
    allowed: row.count <= limit,
    retryAfterMs: row.count <= limit ? 0 : Math.max(row.resetAt.getTime() - now.getTime(), 0),
  };
}

export async function consumeRateLimits(
  checks: readonly { key: string; rule: RateLimitRule }[],
  now = new Date(),
): Promise<RateLimitResult> {
  let result: RateLimitResult = { allowed: true, retryAfterMs: 0 };
  for (const { key, rule } of checks) {
    const next = await consumeRateLimit(key, rule, now);
    if (!next.allowed) {
      result = { allowed: false, retryAfterMs: Math.max(result.retryAfterMs, next.retryAfterMs) };
    }
  }
  return result;
}
