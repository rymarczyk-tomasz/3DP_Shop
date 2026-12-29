import type { Prisma } from "@/generated/prisma/client";
import { NotificationKind, OrderStatus, ShipmentStatus } from "@/generated/prisma/enums";
import { queueOrderNotification } from "@/lib/notifications/orders";
import { canTransition, transitionOrder } from "@/lib/orders/status";

// One path for a tracking update, from a webhook or the sync-shipments job. A delivered parcel
// also completes the order; about a returned one the owner gets an e-mail, sent by the
// retry-post-payment job.
export async function applyShipmentStatus(
  tx: Prisma.TransactionClient,
  {
    shipmentId,
    orderId,
    status,
    actorLabel,
  }: { shipmentId: string; orderId: string; status: ShipmentStatus; actorLabel: string },
): Promise<void> {
  // The same status again is no movement, so the time of the last one stays.
  await tx.shipment.updateMany({
    where: { id: shipmentId, status: { not: status } },
    data: { status, statusChangedAt: new Date() },
  });
  if (status === ShipmentStatus.RETURNED) {
    await queueOrderNotification(tx, orderId, NotificationKind.ADMIN_PARCEL_RETURNED);
  }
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
