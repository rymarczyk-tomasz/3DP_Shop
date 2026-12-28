import { z } from "zod";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { OrderStatus } from "@/generated/prisma/enums";
import { recordAudit } from "@/lib/admin/audit";
import { buildOrdersCsv } from "@/lib/admin/orders-csv";
import { noStore, refuse, runAdminRoute } from "@/lib/admin/route";
import { db } from "@/lib/db";
import { warsawDayKey } from "@/lib/warsaw-day";

export const runtime = "nodejs";

const route = {
  name: "order-export",
  path: "/api/admin/orders/export",
  limit: { limit: 20, windowMs: 15 * 60 * 1000 },
};
const bodySchema = z.object({ status: z.enum(OrderStatus).optional() });

// POST /api/admin/orders/export: a file with customers' names and e-mails, so every export is
// audited.
export async function POST(request: Request): Promise<Response> {
  return runAdminRoute(route, request, async (actor) => {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse("invalid_input", 400);

    const { status } = parsed.data;
    const { csv, rows } = await buildOrdersCsv(status);
    // Before the file leaves: no export without a trace.
    await recordAudit(db, actor, {
      action: "order.export",
      entityType: "Order",
      entityId: "export",
      after: { status: status ?? "ALL", rows },
    });
    const fileName = adminOrdersContent.export.fileName(warsawDayKey(new Date()));
    return new Response(csv, {
      headers: {
        ...noStore,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
