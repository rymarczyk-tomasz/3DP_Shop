import { constants } from "node:os";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { authorizeAdmin } from "@/lib/auth/session";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { AdminActionResult, AdminContext } from "@/lib/types/admin";

// Generous for the owner at work, tight for a script with a stolen session.
export const adminWriteRule: RateLimitRule = { limit: 300, windowMs: 15 * 60 * 1000 };

// Prisma ("P2002"), Node ("ERR_INVALID_ARG_TYPE") and system codes ("ECONNRESET").
function isTechnicalCode(code: unknown): code is string {
  return (
    typeof code === "string" &&
    (/^P\d{4}$/.test(code) ||
      /^ERR_[A-Z0-9_]{1,60}$/.test(code) ||
      Object.hasOwn(constants.errno, code) ||
      code === "ENOTFOUND")
  );
}

// Only names and codes of a known shape: a library may put anything into either property, and
// the log must never hold personal data.
function describeError(error: unknown): { error: string; code?: string } {
  if (!(error instanceof Error)) return { error: typeof error };
  const code = (error as { code?: unknown }).code;
  return {
    error: /^[A-Za-z]{0,60}Error$/.test(error.name) ? error.name : "Error",
    ...(isTechnicalCode(code) ? { code } : {}),
  };
}

// A refusal the panel shows as its own message, for example "not_shippable".
export class AdminActionError<E extends string> extends Error {
  constructor(readonly code: E) {
    super(`Admin action refused: ${code}`);
    this.name = "AdminActionError";
  }
}

export type AdminActionDefinition<S extends z.ZodType, E extends string = never> = {
  // For the log, for example "order-ship".
  name: string;
  schema: S;
  // Every code the handler may throw in AdminActionError. The result type lists the same codes.
  refusals?: readonly E[];
  // A counter of its own, for reads such as the order search. Without it the shared write limit.
  limit?: { key: string; rule: RateLimitRule };
};

// Every admin Server Action runs through here: the ADMIN role with 2FA and a session younger
// than 8 hours (the same rules as proxy.ts), a rate limit, Zod, then the handler with the actor
// for AuditLog and OrderEvent. A failure at any step comes back as an answer, never as an
// exception; only redirect() and notFound() pass through.
export async function runAdminAction<S extends z.ZodType, T, E extends string = never>(
  {
    name,
    schema,
    refusals = [],
    limit = { key: "write", rule: adminWriteRule },
  }: AdminActionDefinition<S, E>,
  input: unknown,
  handler: (data: z.output<S>, context: AdminContext) => Promise<T>,
): Promise<AdminActionResult<T, E>> {
  try {
    const requestHeaders = await headers();
    const authorization = await authorizeAdmin("/admin", requestHeaders);
    if (!authorization.ok) return { ok: false, error: "unauthorized" };

    const actorId = authorization.session.user.id;
    const { allowed } = await consumeRateLimit(
      `admin:${limit.key}:user:${hmacSha256(actorId)}`,
      limit.rule,
    );
    if (!allowed) return { ok: false, error: "rate_limited" };

    const parsed = await schema.safeParseAsync(input);
    if (!parsed.success) return { ok: false, error: "invalid_input" };

    const data = await handler(parsed.data, {
      actorId,
      actorLabel: `admin:${actorId}`,
      ip: clientIpFrom(requestHeaders),
    });
    return { ok: true, data };
  } catch (error) {
    // redirect() and notFound() work by throwing; Next.js has to receive them.
    unstable_rethrow(error);
    if (error instanceof AdminActionError) {
      const refusal = refusals.find((code) => code === error.code);
      if (refusal !== undefined) return { ok: false, error: refusal };
    }
    // The action, the kind of error and its code (Prisma "P2002", Node "ECONNRESET"), never the
    // message: it may quote the input, which holds personal data.
    console.error("[admin] action failed", { action: name, ...describeError(error) });
    return { ok: false, error: "server_error" };
  }
}
