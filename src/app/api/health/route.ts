import { NextResponse, connection } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

// For the container's health check and an uptime monitor: the server runs and reaches its
// database. Says nothing else, because anyone may ask.
export async function GET(): Promise<NextResponse> {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" }, { headers });
  } catch (error) {
    // The name only: a message could quote the address of the database.
    console.error("[health] database unreachable:", error instanceof Error ? error.name : "error");
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers });
  }
}
