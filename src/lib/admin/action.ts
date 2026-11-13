import { headers } from "next/headers";
import type { z } from "zod";
import { authorizeAdmin } from "@/lib/auth/session";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { AdminActionResult, AdminContext } from "@/lib/types/admin";

// Generous for the owner at work, tight for a script with a stolen session.
export const adminWriteRule: RateLimitRule = { limit: 300, windowMs: 15 * 60 * 1000 };

// A refusal the panel shows as its own message, for example "not_shippable".
export class AdminActionError<E extends string> extends Error {
  constructor(readonly code: E) {
    super(`Admin action refused: ${code}`);
    this.name = "AdminActionError";
  }
}

// Every admin Server Action runs through here: the ADMIN role with 2FA and a session younger
// than 8 hours (the same rules as proxy.ts), a rate limit, Zod, then the handler with the actor
// for AuditLog and OrderEvent.
export async function runAdminAction<S extends z.ZodType, T, E extends string = never>(
  name: string,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, context: AdminContext) => Promise<T>,
): Promise<AdminActionResult<T, E>> {
  const requestHeaders = await headers();
  const authorization = await authorizeAdmin("/admin", requestHeaders);
  if (!authorization.ok) return { ok: false, error: "unauthorized" };

  const actorId = authorization.session.user.id;
  const { allowed } = await consumeRateLimit(
    `admin:write:user:${hmacSha256(actorId)}`,
    adminWriteRule,
  );
  if (!allowed) return { ok: false, error: "rate_limited" };

  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  try {
    const data = await handler(parsed.data, {
      actorId,
      actorLabel: `admin:${actorId}`,
      ip: clientIpFrom(requestHeaders),
    });
    return { ok: true, data };
  } catch (error) {
    if (error instanceof AdminActionError) return { ok: false, error: error.code as E };
    // Technical reason only: the input may hold personal data.
    console.error(`admin action ${name} failed`, error instanceof Error ? error.name : error);
    return { ok: false, error: "server_error" };
  }
}
