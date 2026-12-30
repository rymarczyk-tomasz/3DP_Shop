import type { NextResponse } from "next/server";
import { needsOutsideAlarm } from "@/lib/alerts/current";
import { healthResponse } from "@/lib/health-response";

export const runtime = "nodejs";

// For an uptime monitor outside the server: 503 when the cron jobs have stopped, no e-mail
// goes out or the nightly backup is missing. Which one is only on the dashboard. Not for the
// container's health check: a restart of the app helps with none of them.
export function GET(): Promise<NextResponse> {
  return healthResponse("health/background", async () =>
    (await needsOutsideAlarm()) ? { ok: false, status: "attention" } : { ok: true, status: "ok" },
  );
}
