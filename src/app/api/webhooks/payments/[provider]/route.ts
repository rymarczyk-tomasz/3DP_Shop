import { NextResponse } from "next/server";
import { markOrderPaid, markPaymentFailed } from "@/lib/orders/mark-paid";
import { settleRefund } from "@/lib/orders/settle-refund";
import { getPaymentProviderById } from "@/lib/payments/registry";
import { isEventRecorded, recordEvent } from "@/lib/payments/webhook-events";

export const runtime = "nodejs";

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
  if (event.kind === "ignored") {
    return NextResponse.json({ ok: true });
  }

  if (await isEventRecorded(provider.id, event.eventId)) {
    return NextResponse.json({ ok: true });
  }

  // Both paths are idempotent on their own, so an event delivered twice before it was recorded
  // still changes nothing the second time.
  const actorLabel = `webhook:${provider.id}`;
  if (event.kind === "refund") {
    const settled = await settleRefund({
      refund: { provider: provider.id, externalRefundId: event.externalRefundId },
      outcome: event.status,
      externalId: event.externalRefundId,
      actorLabel,
    });
    // The operator's own id may not be saved yet; 409 makes it try again.
    if (settled === "unknown_refund") {
      return NextResponse.json({ error: "unknown_refund" }, { status: 409 });
    }
    await recordEvent(provider.id, event.eventId);
    return NextResponse.json({ ok: true });
  }

  const reference = { provider: provider.id, externalId: event.externalId };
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
