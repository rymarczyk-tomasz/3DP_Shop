import type { NextResponse } from "next/server";
import { needsOutsideAlarm } from "@/lib/alerts/current";
import { healthResponse } from "@/lib/health-response";

export const runtime = "nodejs";

// For an uptime monitor outside the server: 503 when the cron jobs have stopped or no e-mail goes
// out, the two failures the shop cannot report by itself. Which one is only on the dashboard. Not
// for the container's health check: a restart of the app helps with neither.
export function GET(): Promise<NextResponse> {
  return healthResponse("health/background", async () =>
    (await needsOutsideAlarm()) ? { ok: false, status: "attention" } : { ok: true, status: "ok" },
  );
}
