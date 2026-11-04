import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ShipmentStatus } from "@/generated/prisma/enums";
import { canTransition, transitionOrder } from "@/lib/orders/status";

// One path for a tracking update, from a webhook or the sync-shipments job. A delivered parcel
// also completes the order.
export async function applyShipmentStatus(
  tx: Prisma.TransactionClient,
  {
    shipmentId,
    orderId,
    status,
    actorLabel,
  }: { shipmentId: string; orderId: string; status: ShipmentStatus; actorLabel: string },
): Promise<void> {
  await tx.shipment.update({ where: { id: shipmentId }, data: { status } });
  if (status !== ShipmentStatus.DELIVERED) {
    return;
  }
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { status: true },
  });
  if (canTransition(order.status, OrderStatus.DELIVERED, "system")) {
    await transitionOrder(tx, {
      orderId,
      from: order.status,
      to: OrderStatus.DELIVERED,
      actor: "system",
      actorLabel,
    });
  }
}
