import { NextResponse } from "next/server";
import { z } from "zod";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { getShippingProvider } from "@/lib/shipping/registry";

export const runtime = "nodejs";

const querySchema = z.object({
  carrier: z.enum(ShippingCarrier),
  q: z.string().trim().max(100).default(""),
  // A point chosen on the broker's map, checked here before the form takes it.
  id: z
    .string()
    .regex(/^[A-Za-z0-9-]{3,20}$/)
    .optional(),
});

// Typing in the search field sends a request per pause, so the limit is generous.
const searchesPerIp = { limit: 60, windowMs: 60 * 1000 };

// Pickup point search for the checkout dialog, and the check of a point chosen on the map. Public data, but rate limited because each
// request may cost a call to the shipping broker.
export async function GET(request: Request): Promise<NextResponse> {
  const ip = clientIpFrom(request.headers);
  if (ip) {
    const limit = await consumeRateLimit(`pickup-points:ip:${hmacSha256(ip)}`, searchesPerIp);
    if (!limit.allowed) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
  }

  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  if (parsed.data.id) {
    const point = await getShippingProvider().getPickupPoint({
      carrier: parsed.data.carrier,
      pointId: parsed.data.id,
    });
    return NextResponse.json(
      { point },
      { status: point ? 200 : 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  const points = await getShippingProvider().findPickupPoints({
    carrier: parsed.data.carrier,
    query: parsed.data.q,
    limit: 10,
  });
  return NextResponse.json({ points }, { headers: { "Cache-Control": "no-store" } });
}
