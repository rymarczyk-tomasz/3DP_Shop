import { adminOrdersContent } from "@/content/pl/admin-orders";
import { recordAudit } from "@/lib/admin/audit";
import { hasBrokerLabel } from "@/lib/admin/available-order-actions";
import { noStore, refuse, runAdminRoute } from "@/lib/admin/route";
import { db } from "@/lib/db";
import { getShippingProviderById } from "@/lib/shipping/registry";
import type { LabelRefusal } from "@/lib/types/admin-orders";

export const runtime = "nodejs";

const route = {
  name: "order-label",
  path: "/api/admin/orders/label",
  limit: { limit: 60, windowMs: 15 * 60 * 1000 },
};

const refuseLabel = (error: LabelRefusal, status: number) => refuse(error, status);

// POST /api/admin/orders/[id]/label: the parcel's label as a PDF. It carries the customer's name,
// address and phone, so the rules are those of the CSV export: audited before the file leaves,
// kept by no cache.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return runAdminRoute(route, request, async (actor) => {
    const { id } = await params;
    const order = await db.order.findUnique({
      where: { id },
      select: { number: true, shipment: { select: { provider: true, externalId: true } } },
    });
    const shipment = order?.shipment ?? null;
    if (!order || !hasBrokerLabel(shipment)) return refuseLabel("label_missing", 404);

    // The broker that took the parcel, also after the shop switched to another one.
    const provider = getShippingProviderById(shipment.provider);
    if (!provider) return refuseLabel("label_failed", 502);
    let label: Awaited<ReturnType<typeof provider.getLabel>>;
    try {
      label = await provider.getLabel({ externalId: shipment.externalId });
    } catch (error) {
      // Not issued yet, or the broker is down: worth another try in a moment.
      console.error(
        `[shipping] label for order ${order.number} failed`,
        error instanceof Error ? error.name : "unknown",
      );
      return refuseLabel("label_failed", 502);
    }

    await recordAudit(db, actor, {
      action: "order.label_download",
      entityType: "Order",
      entityId: id,
    });
    const fileName = adminOrdersContent.label.fileName(order.number);
    return new Response(new Uint8Array(label.data), {
      headers: {
        ...noStore,
        "Content-Type": label.contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
