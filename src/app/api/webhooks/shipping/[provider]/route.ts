import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ShipmentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { canTransition, transitionOrder } from "@/lib/orders/status";
import { getShippingProviderById } from "@/lib/shipping/registry";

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
  if (event.kind !== "status") {
    return NextResponse.json({ ok: true });
  }

  const shipment = await db.shipment.findFirst({
    where: { provider: provider.id, externalId: event.externalId },
    select: { id: true, orderId: true },
  });
  if (!shipment) {
    return NextResponse.json({ error: "unknown_shipment" }, { status: 409 });
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.webhookEvent.create({ data: { provider: provider.id, externalId: event.eventId } });
      await tx.shipment.update({ where: { id: shipment.id }, data: { status: event.status } });
      if (event.status !== ShipmentStatus.DELIVERED) {
        return;
      }
      const order = await tx.order.findUniqueOrThrow({
        where: { id: shipment.orderId },
        select: { status: true },
      });
      if (canTransition(order.status, OrderStatus.DELIVERED, "system")) {
        await transitionOrder(tx, {
          orderId: shipment.orderId,
          from: order.status,
          to: OrderStatus.DELIVERED,
          actor: "system",
          actorLabel: `webhook:${provider.id}`,
        });
      }
    });
  } catch (error) {
    // Delivered before: the event row already exists.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) {
      throw error;
    }
  }
  return NextResponse.json({ ok: true });
}
