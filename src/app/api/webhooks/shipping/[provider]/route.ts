import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getShippingProviderById } from "@/lib/shipping/registry";
import { applyShipmentStatus } from "@/lib/shipping/shipment-status";

export const runtime = "nodejs";

// Tracking updates. A delivered parcel also completes the order.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
): Promise<NextResponse> {
  const { provider: providerId } = await params;
  const provider = getShippingProviderById(providerId);
  if (!provider?.verifyWebhook) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const event = await provider.verifyWebhook({
    headers: request.headers,
    rawBody: await request.text(),
  });
  if (event.kind === "invalid") {
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }
  // Some brokers count any other body as a failed delivery and send it again.
  const acknowledge = () => NextResponse.json(provider.webhookAcknowledgement ?? { ok: true });
  if (event.kind !== "status") {
    return acknowledge();
  }

  const shipment = await db.shipment.findFirst({
    where: { provider: provider.id, externalId: event.externalId },
    select: { id: true, orderId: true },
  });
  // A parcel the owner sent from the broker's panel, not through the shop. The shipment row is
  // saved seconds after ordering, long before the first notification (about a minute).
  if (!shipment) {
    console.info(`[webhook] ${provider.id}: status for a shipment the shop does not know`);
    return acknowledge();
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.webhookEvent.create({ data: { provider: provider.id, externalId: event.eventId } });
      await applyShipmentStatus(tx, {
        shipmentId: shipment.id,
        orderId: shipment.orderId,
        status: event.status,
        actorLabel: `webhook:${provider.id}`,
      });
    });
  } catch (error) {
    // Delivered before: the event row already exists.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) {
      throw error;
    }
  }
  return acknowledge();
}
