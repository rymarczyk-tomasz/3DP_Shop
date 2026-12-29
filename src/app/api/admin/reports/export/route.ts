import { adminReportsContent } from "@/content/pl/admin-reports";
import { recordAudit } from "@/lib/admin/audit";
import { buildReportCsv } from "@/lib/admin/reports-csv";
import { runAdminRoute } from "@/lib/admin/route";
import { fileResponse, refuse } from "@/lib/route-response";
import { db } from "@/lib/db";
import { reportExportSchema } from "@/lib/validation/admin-reports";

export const runtime = "nodejs";

const route = {
  name: "report-export",
  path: "/api/admin/reports/export",
  limit: { limit: 20, windowMs: 15 * 60 * 1000 },
};

// POST /api/admin/reports/export: one report of a period. No personal data, but the figures of the
// shop, so the rules are those of the order export.
export async function POST(request: Request): Promise<Response> {
  return runAdminRoute(route, request, async (actor) => {
    const parsed = reportExportSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse("invalid_input", 400);

    const { report, from, to } = parsed.data;
    const { csv, rows } = await buildReportCsv(report, { from, to });
    // Before the file leaves: no export without a trace.
    await recordAudit(db, actor, {
      action: "report.export",
      entityType: "Report",
      entityId: report,
      after: { from, to, rows },
    });
    const { fileName, fileNames } = adminReportsContent.export;
    return fileResponse(csv, {
      fileName: fileName(fileNames[report], from, to),
      contentType: "text/csv; charset=utf-8",
    });
  });
}
