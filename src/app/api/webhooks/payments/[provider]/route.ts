import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { markOrderPaid, markPaymentFailed } from "@/lib/orders/mark-paid";
import { getPaymentProviderById } from "@/lib/payments/registry";

export const runtime = "nodejs";

// Records the event; false when this provider already delivered it.
async function recordEvent(provider: string, eventId: string): Promise<boolean> {
  try {
    await db.webhookEvent.create({ data: { provider, externalId: eventId } });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return false;
    }
    throw error;
  }
}

// docs/ARCHITECTURE.md, section 4. The module verifies the signature; only then does the route
// touch the database. Operators retry on any non-2xx answer.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
): Promise<NextResponse> {
  const { provider: providerId } = await params;
  const provider = getPaymentProviderById(providerId);
  if (!provider) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const rawBody = await request.text();
  const event = await provider.verifyWebhook({ headers: request.headers, rawBody });
  if (event.kind === "invalid") {
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }
  // Refunds arrive with the admin panel in stage 10.
  if (event.kind !== "payment") {
    return NextResponse.json({ ok: true });
  }

  const delivered = await db.webhookEvent.findUnique({
    where: { provider_externalId: { provider: provider.id, externalId: event.eventId } },
    select: { id: true },
  });
  if (delivered) {
    return NextResponse.json({ ok: true });
  }

  // Both paths are idempotent on their own, so an event delivered twice before it was recorded
  // still changes nothing the second time.
  const reference = { provider: provider.id, externalId: event.externalId };
  const actorLabel = `webhook:${provider.id}`;
  const result =
    event.status === "failed"
      ? await markPaymentFailed(reference, actorLabel)
      : await markOrderPaid({
          payment: reference,
          amountGross: event.amountGross,
          currency: event.currency,
          actorLabel,
        });
  // The payment row is written right after the operator accepts it, so a very fast
  // notification can arrive first. 409 makes the operator try again.
  if (result === "unknown_payment") {
    return NextResponse.json({ error: "unknown_payment" }, { status: 409 });
  }
  await recordEvent(provider.id, event.eventId);
  return NextResponse.json({ ok: true });
}
