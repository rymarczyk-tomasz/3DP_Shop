import { getSession } from "@/lib/auth/session";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";

// For account Server Actions and Route Handlers: the signed-in user or null, never a redirect.
// proxy.ts only checks that a session exists; every entry point asks again here.
export async function authorizeUser(requestHeaders?: Headers) {
  const session = await getSession(requestHeaders);
  if (!session) return null;
  return { id: session.user.id, email: session.user.email, role: session.user.role };
}

export type AccountUser = NonNullable<Awaited<ReturnType<typeof authorizeUser>>>;

// Changes in the panel: generous for a person, tight for a script.
export const accountWriteRule: RateLimitRule = { limit: 60, windowMs: 15 * 60 * 1000 };

export async function consumeAccountLimit(
  purpose: string,
  userId: string,
  rule: RateLimitRule = accountWriteRule,
): Promise<boolean> {
  const { allowed } = await consumeRateLimit(`account:${purpose}:user:${hmacSha256(userId)}`, rule);
  return allowed;
}
