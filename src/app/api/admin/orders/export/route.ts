import { z } from "zod";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { OrderStatus } from "@/generated/prisma/enums";
import { recordAudit } from "@/lib/admin/audit";
import { warsawDayKey } from "@/lib/admin/dashboard-stats";
import { buildOrdersCsv } from "@/lib/admin/orders-csv";
import { authorizeAdmin } from "@/lib/auth/session";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { isSameOrigin } from "@/lib/same-origin";
import type { AdminActionFailure } from "@/lib/types/admin";

export const runtime = "nodejs";

const exportRule = { limit: 20, windowMs: 15 * 60 * 1000 };
const bodySchema = z.object({ status: z.enum(OrderStatus).optional() });

const headers = { "Cache-Control": "no-store" };

function refuse(error: AdminActionFailure, status: number): Response {
  return Response.json({ error }, { status, headers });
}

// POST /api/admin/orders/export: a file with customers' names and e-mails. Only a POST from the
// panel itself, so no link or foreign page can start a download, and every export is audited.
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse("unauthorized", 403);
  const authorization = await authorizeAdmin("/api/admin/orders/export", request.headers);
  if (!authorization.ok) {
    return refuse("unauthorized", authorization.access === "not_admin" ? 401 : 403);
  }
  const actorId = authorization.session.user.id;

  try {
    const { allowed } = await consumeRateLimit(
      `admin:order-export:user:${hmacSha256(actorId)}`,
      exportRule,
    );
    if (!allowed) return refuse("rate_limited", 429);
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse("invalid_input", 400);

    const { status } = parsed.data;
    const { csv, rows } = await buildOrdersCsv(status);
    // Before the file leaves: no export without a trace.
    await recordAudit(
      db,
      { actorId, ip: clientIpFrom(request.headers) },
      {
        action: "order.export",
        entityType: "Order",
        entityId: "export",
        after: { status: status ?? "ALL", rows },
      },
    );
    const fileName = adminOrdersContent.export.fileName(warsawDayKey(new Date()));
    return new Response(csv, {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[admin] order export failed", error instanceof Error ? error.name : "unknown");
    return refuse("server_error", 500);
  }
}
