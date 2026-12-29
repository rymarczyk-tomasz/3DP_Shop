import { adminNewsletterContent } from "@/content/pl/admin-newsletter";
import { recordAudit } from "@/lib/admin/audit";
import { buildNewsletterCsv } from "@/lib/admin/newsletter";
import { runAdminRoute } from "@/lib/admin/route";
import { db } from "@/lib/db";
import { fileResponse } from "@/lib/route-response";
import { warsawDayKey } from "@/lib/warsaw-day";

export const runtime = "nodejs";

const route = {
  name: "newsletter-export",
  path: "/api/admin/newsletter/export",
  limit: { limit: 20, windowMs: 15 * 60 * 1000 },
};

// POST /api/admin/newsletter/export: everyone who gets the newsletter now, with the link to leave.
export async function POST(request: Request): Promise<Response> {
  return runAdminRoute(route, request, async (actor) => {
    const { csv, rows } = await buildNewsletterCsv();
    // Before the file leaves: no export without a trace. Only how many addresses there were.
    await recordAudit(db, actor, {
      action: "newsletter.export",
      entityType: "NewsletterSubscriber",
      entityId: "export",
      after: { rows },
    });
    return fileResponse(csv, {
      fileName: adminNewsletterContent.export.fileName(warsawDayKey(new Date())),
      contentType: "text/csv; charset=utf-8",
    });
  });
}
