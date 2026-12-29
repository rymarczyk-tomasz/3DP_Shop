import type { Prisma } from "@/generated/prisma/client";
import {
  NotificationKind,
  OrderStatus,
  ProductAvailability,
  ShipmentStatus,
} from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import {
  notifySafely,
  orderNotifications,
  queueOrderNotification,
} from "@/lib/notifications/orders";
import { readShippingBlock } from "@/lib/orders/refund-state";
import { canTransition, transitionOrder } from "@/lib/orders/status";

// The two status changes the admin makes directly. Every other status comes from a payment, a
// shipment, a cancellation or a refund, each with its own function.

type AdminChange = { actorLabel: string; audit: AuditActor };

export type StatusChangeResult = "changed" | "not_found" | "not_allowed";

async function changeStatus(
  orderId: string,
  to: OrderStatus,
  { actorLabel, audit }: AdminChange,
  alsoChange: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<StatusChangeResult> {
  return db.$transaction(async (tx) => {
    const [order] = await tx.$queryRaw<{ status: OrderStatus }[]>`
      SELECT "status" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    if (!order) return "not_found";
    if (!canTransition(order.status, to, "admin")) return "not_allowed";
    if (
      to === OrderStatus.IN_PROGRESS &&
      (await readShippingBlock(tx, orderId)) === "nothing_left"
    ) {
      return "not_allowed";
    }
    await transitionOrder(tx, { orderId, from: order.status, to, actor: "admin", actorLabel });
    await alsoChange(tx);
    await recordAudit(tx, audit, {
      action: "order.status_change",
      entityType: "Order",
      entityId: orderId,
      before: { status: order.status },
      after: { status: to },
    });
    return "changed";
  });
}

// PAID → IN_PROGRESS. Only a customer waiting for a made-to-order product gets an e-mail: a
// ready one leaves within two days anyway.
export async function startOrderProgress(
  orderId: string,
  change: AdminChange,
): Promise<StatusChangeResult> {
  let tellCustomer = false;
  const result = await changeStatus(orderId, OrderStatus.IN_PROGRESS, change, async (tx) => {
    const madeToOrder = await tx.orderItem.count({
      where: { orderId, availability: ProductAvailability.MADE_TO_ORDER },
    });
    tellCustomer = madeToOrder > 0;
    if (tellCustomer) {
      await queueOrderNotification(tx, orderId, NotificationKind.ORDER_IN_PROGRESS);
    }
  });
  if (result === "changed" && tellCustomer) {
    await notifySafely(() => orderNotifications.orderInProgress(orderId));
  }
  return result;
}

// SHIPPED → DELIVERED by hand, for parcels without tracking updates. No e-mail.
export function markOrderDelivered(
  orderId: string,
  change: AdminChange,
): Promise<StatusChangeResult> {
  return changeStatus(orderId, OrderStatus.DELIVERED, change, async (tx) => {
    // A parcel the carrier returned keeps that status: it explains the order later.
    await tx.shipment.updateMany({
      where: { orderId, status: { not: ShipmentStatus.RETURNED } },
      data: { status: ShipmentStatus.DELIVERED, statusChangedAt: new Date() },
    });
  });
}
