import { authorizeAdmin } from "@/lib/auth/session";
import type { AuditActor } from "@/lib/admin/audit";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { isSameOrigin } from "@/lib/same-origin";

export const noStore = { "Cache-Control": "no-store" };

export function refuse(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: noStore });
}

// A file to save, kept by no cache and never opened as another type.
export function fileResponse(
  body: BodyInit,
  { fileName, contentType }: { fileName: string; contentType: string },
): Response {
  return new Response(body, {
    headers: {
      ...noStore,
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

type AdminRoute = {
  // For the log and the limit counter, for example "order-export".
  name: string;
  path: string;
  limit: RateLimitRule;
};

// What runAdminAction() is for Server Actions: every Route Handler of the panel runs through
// here. Only a POST from the panel itself, so no link or foreign page can start it; the ADMIN
// role with 2FA and a session younger than 8 hours; a limit of its own. The handler validates its
// input and writes AuditLog.
export async function runAdminRoute(
  { name, path, limit }: AdminRoute,
  request: Request,
  handler: (actor: AuditActor) => Promise<Response>,
): Promise<Response> {
  if (!isSameOrigin(request)) return refuse("unauthorized", 403);
  const authorization = await authorizeAdmin(path, request.headers);
  if (!authorization.ok) {
    return refuse("unauthorized", authorization.access === "not_admin" ? 401 : 403);
  }
  const actorId = authorization.session.user.id;

  try {
    const { allowed } = await consumeRateLimit(`admin:${name}:user:${hmacSha256(actorId)}`, limit);
    if (!allowed) return refuse("rate_limited", 429);
    return await handler({ actorId, ip: clientIpFrom(request.headers) });
  } catch (error) {
    console.error(`[admin] ${name} failed`, error instanceof Error ? error.name : "unknown");
    return refuse("server_error", 500);
  }
}
