import { adminCustomersContent } from "@/content/pl/admin-customers";
import { buildAccountExport, buildGuestExport } from "@/lib/account/export";
import { recordAudit } from "@/lib/admin/audit";
import { auditedCustomer } from "@/lib/admin/audited-customer";
import { findCustomer } from "@/lib/admin/customers";
import { noStore, refuse, runAdminRoute } from "@/lib/admin/route";
import { db } from "@/lib/db";
import { customerRefSchema } from "@/lib/validation/admin-customers";
import { warsawDayKey } from "@/lib/warsaw-day";

export const runtime = "nodejs";

const route = {
  name: "customer-export",
  path: "/api/admin/customers/export",
  limit: { limit: 20, windowMs: 15 * 60 * 1000 },
};

// POST /api/admin/customers/export: everything the shop holds about one customer, for a request
// under RODO. The same file the customer downloads in their account.
export async function POST(request: Request): Promise<Response> {
  return runAdminRoute(route, request, async (actor) => {
    const ref = customerRefSchema.safeParse(await request.json().catch(() => null));
    if (!ref.success) return refuse("invalid_input", 400);
    const customer = await findCustomer(ref.data);
    if (customer?.kind !== ref.data.kind) return refuse("not_found", 404);

    const data =
      customer.kind === "account"
        ? await buildAccountExport(customer.user.id)
        : await buildGuestExport(customer.pseudonym);
    // Before the file leaves: no export without a trace.
    await recordAudit(db, actor, {
      action: "customer.export",
      ...auditedCustomer(ref.data),
      after: { orders: data.orders.length },
    });
    const fileName = adminCustomersContent.export.fileName(warsawDayKey(new Date()));
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        ...noStore,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
