import { NextResponse } from "next/server";
import { z } from "zod";
import { recordBackup } from "@/lib/alerts/backup";
import { isCronRequestAuthorized } from "@/lib/cron/auth";

export const runtime = "nodejs";

const reportSchema = z.object({ ok: z.boolean() });

// The result of a backup, from the backup container. Like the jobs, closed from outside by Caddy
// (deploy/caddy/Caddyfile) and by CRON_SECRET.
export async function POST(request: Request): Promise<NextResponse> {
  if (!isCronRequestAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const report = reportSchema.safeParse(await request.json().catch(() => null));
  if (!report.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  await recordBackup(report.data.ok);
  console.info(`[backup] ${report.data.ok ? "succeeded" : "failed"}`);
  return NextResponse.json({ recorded: true });
}
