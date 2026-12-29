import { recordAudit } from "@/lib/admin/audit";
import { runAdminRoute } from "@/lib/admin/route";
import { db } from "@/lib/db";
import { invoicePdfResponse } from "@/lib/invoices/pdf-response";

export const runtime = "nodejs";

const route = {
  name: "invoice-pdf",
  path: "/api/admin/invoices/pdf",
  limit: { limit: 60, windowMs: 15 * 60 * 1000 },
};

// POST /api/admin/invoices/[id]/pdf: an invoice or a correction. It carries the buyer's data, so it
// is audited before the file leaves, like a shipping label.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return runAdminRoute(route, request, async (actor) => {
    const { id } = await params;
    return invoicePdfResponse(id, { onlyFinal: false }, () =>
      recordAudit(db, actor, {
        action: "order.invoice_download",
        entityType: "Invoice",
        entityId: id,
      }),
    );
  });
}
