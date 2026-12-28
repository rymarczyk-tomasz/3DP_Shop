import { adminOrdersContent } from "@/content/pl/admin-orders";
import { recordAudit } from "@/lib/admin/audit";
import { hasBrokerLabel } from "@/lib/admin/available-order-actions";
import { authorizeAdmin } from "@/lib/auth/session";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { isSameOrigin } from "@/lib/same-origin";
import { getShippingProviderById } from "@/lib/shipping/registry";
import type { AdminActionFailure } from "@/lib/types/admin";
import type { LabelRefusal } from "@/lib/types/admin-orders";

export const runtime = "nodejs";

const labelRule = { limit: 60, windowMs: 15 * 60 * 1000 };

const headers = { "Cache-Control": "no-store" };

function refuse(error: AdminActionFailure | LabelRefusal, status: number): Response {
  return Response.json({ error }, { status, headers });
}

// POST /api/admin/orders/[id]/label: the parcel's label as a PDF. It carries the customer's name,
// address and phone, so the rules are those of the CSV export: only from the panel itself,
// audited before the file leaves, kept by no cache.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  if (!isSameOrigin(request)) return refuse("unauthorized", 403);
  const authorization = await authorizeAdmin("/api/admin/orders/label", request.headers);
  if (!authorization.ok) {
    return refuse("unauthorized", authorization.access === "not_admin" ? 401 : 403);
  }
  const actorId = authorization.session.user.id;

  try {
    const { allowed } = await consumeRateLimit(
      `admin:order-label:user:${hmacSha256(actorId)}`,
      labelRule,
    );
    if (!allowed) return refuse("rate_limited", 429);

    const { id } = await params;
    const order = await db.order.findUnique({
      where: { id },
      select: { number: true, shipment: { select: { provider: true, externalId: true } } },
    });
    const shipment = order?.shipment ?? null;
    if (!order || !hasBrokerLabel(shipment)) return refuse("label_missing", 404);

    // The broker that took the parcel, also after the shop switched to another one.
    const provider = getShippingProviderById(shipment.provider);
    if (!provider) return refuse("label_failed", 502);
    let label: Awaited<ReturnType<typeof provider.getLabel>>;
    try {
      label = await provider.getLabel({ externalId: shipment.externalId });
    } catch (error) {
      // Not issued yet, or the broker is down: worth another try in a moment.
      console.error(
        `[shipping] label for order ${order.number} failed`,
        error instanceof Error ? error.name : "unknown",
      );
      return refuse("label_failed", 502);
    }

    await recordAudit(
      db,
      { actorId, ip: clientIpFrom(request.headers) },
      { action: "order.label_download", entityType: "Order", entityId: id },
    );
    const fileName = adminOrdersContent.label.fileName(order.number);
    return new Response(new Uint8Array(label.data), {
      headers: {
        ...headers,
        "Content-Type": label.contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[admin] order label failed", error instanceof Error ? error.name : "unknown");
    return refuse("server_error", 500);
  }
}
