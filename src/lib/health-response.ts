import { NextResponse, connection } from "next/server";

// Answers of /api/health and /api/health/background. A status and nothing else, because anyone may
// ask.
export async function healthResponse(
  name: string,
  check: () => Promise<{ ok: boolean; status: string }>,
): Promise<NextResponse> {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    const { ok, status } = await check();
    return NextResponse.json({ status }, { status: ok ? 200 : 503, headers });
  } catch (error) {
    // The name only: a message could quote the address of the database.
    console.error(`[${name}] database unreachable:`, error instanceof Error ? error.name : "error");
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers });
  }
}
