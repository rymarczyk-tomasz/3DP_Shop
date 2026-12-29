import type { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { healthResponse } from "@/lib/health-response";

export const runtime = "nodejs";

// For the container's health check and an uptime monitor: the server runs and reaches its
// database.
export function GET(): Promise<NextResponse> {
  return healthResponse("health", async () => {
    await db.$queryRaw`SELECT 1`;
    return { ok: true, status: "ok" };
  });
}
