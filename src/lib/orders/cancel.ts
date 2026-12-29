import { NotificationKind, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import {
  notifySafely,
  orderNotifications,
  queueOrderNotification,
} from "@/lib/notifications/orders";
import { releaseDiscountRedemption } from "@/lib/orders/discount-redemption";
import { reconcileOrderPayments } from "@/lib/orders/reconcile-payments";
import { transitionOrder, unpaidStatuses, type StatusActor } from "@/lib/orders/status";

// What cancelling means, for the payment deadline, the admin panel and the customer alike. The caller holds
// the lock on the order row.
export async function applyCancellation(
  tx: Prisma.TransactionClient,
  {
    orderId,
    from,
    actor,
    actorLabel,
    eventType,
    now,
  }: {
    orderId: string;
    from: OrderStatus;
    actor: StatusActor;
    actorLabel: string;
    eventType?: string;
    now: Date;
  },
): Promise<boolean> {
  const moved = await transitionOrder(tx, {
    orderId,
    from,
    to: OrderStatus.CANCELLED,
    actor,
    actorLabel,
    eventType,
  });
  if (!moved) return false;
  await tx.payment.updateMany({
    where: { orderId, status: PaymentStatus.PENDING },
    data: { status: PaymentStatus.FAILED },
  });
  await releaseDiscountRedemption(tx, orderId, now);
  await queueOrderNotification(tx, orderId, NotificationKind.ORDER_CANCELLED);
  return true;
}

export type CancelOrderResult =
  | "cancelled"
  | "not_found"
  | "not_cancellable"
  // The operator already had the money: the order is paid now and stays open.
  | "paid_meanwhile"
  // The operator has a payment that does not match the order, so a person has to look first.
  | "payment_problem"
  // The operator did not answer, so nobody knows whether the customer paid.
  | "payment_check_failed";

// Cancelling by the admin, whose changes leave an audit row, or by the customer, whose changes
// are in the order's history. The caller has authorised the order. The operator is asked first, outside any transaction, so a payment
// whose notification is late is never lost (docs/ARCHITECTURE.md, section 4).
export async function cancelOrder(
  orderId: string,
  { actorLabel, audit, now = new Date() }: { actorLabel: string; audit?: AuditActor; now?: Date },
): Promise<CancelOrderResult> {
  const readStatus = async () =>
    (await db.order.findUnique({ where: { id: orderId }, select: { status: true } }))?.status;

  const status = await readStatus();
  if (!status) return "not_found";
  if (!unpaidStatuses.includes(status)) return "not_cancellable";

  let check: Awaited<ReturnType<typeof reconcileOrderPayments>>;
  try {
    check = await reconcileOrderPayments(
      orderId,
      actorLabel,
      audit && { actor: audit, action: "order.payment_found" },
    );
  } catch (error) {
    console.error(
      `Cancelling order ${orderId}: payment check failed`,
      error instanceof Error ? error.name : "unknown",
    );
    return "payment_check_failed";
  }
  if (check !== "not_paid") {
    const current = await readStatus();
    return current && unpaidStatuses.includes(current) ? "payment_problem" : "paid_meanwhile";
  }

  const cancelled = await db.$transaction(async (tx) => {
    const [order] = await tx.$queryRaw<{ status: OrderStatus }[]>`
      SELECT "status" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    // A payment or another admin may have been faster.
    if (!order || !unpaidStatuses.includes(order.status)) return false;
    await applyCancellation(tx, {
      orderId,
      from: order.status,
      actor: audit ? "admin" : "customer",
      actorLabel,
      now,
    });
    if (audit) {
      await recordAudit(tx, audit, {
        action: "order.cancel",
        entityType: "Order",
        entityId: orderId,
        before: { status: order.status },
        after: { status: OrderStatus.CANCELLED },
      });
    }
    return true;
  });
  if (!cancelled) return "not_cancellable";
  await notifySafely(() => orderNotifications.orderCancelled(orderId));
  return "cancelled";
}
