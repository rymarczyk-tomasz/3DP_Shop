import { OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { notifySafely, orderNotifications } from "@/lib/notifications/orders";
import { applyCancellation } from "@/lib/orders/cancel";
import { unpaidStatuses } from "@/lib/orders/status";
import { reconcileOrderPayments } from "@/lib/orders/reconcile-payments";

const batchSize = 100;

// Cancels orders past their payment deadline, frees the discount code and tells the customer.
// Each order has its own transaction, so a run that stops halfway is simply continued next time.
// Before cancelling, the operator is asked about the order's waiting payments: a paid order is
// marked paid instead, and one the operator cannot be asked about now waits for the next run.
export async function expireUnpaidOrders(
  now = new Date(),
): Promise<{ cancelled: number; paidOnCheck: number; postponed: number }> {
  const due = await db.order.findMany({
    where: { status: { in: [...unpaidStatuses] }, paymentDeadlineAt: { lte: now } },
    orderBy: { paymentDeadlineAt: "asc" },
    take: batchSize,
    select: { id: true },
  });

  let cancelled = 0;
  let paidOnCheck = 0;
  let postponed = 0;
  for (const { id } of due) {
    try {
      const check = await reconcileOrderPayments(id, "cron:expire-unpaid-orders");
      // A wrong amount was reported to the admin and does not keep the order open.
      if (check !== "not_paid" && check !== "amount_mismatch") {
        paidOnCheck += 1;
        continue;
      }
    } catch (error) {
      postponed += 1;
      console.error(
        `expire-unpaid-orders: payment check failed for order ${id}, kept for the next run`,
        error instanceof Error ? error.message : error,
      );
      continue;
    }

    const changed = await db.$transaction(async (tx) => {
      const [order] = await tx.$queryRaw<{ status: OrderStatus; paymentDeadlineAt: Date | null }[]>`
        SELECT "status", "paymentDeadlineAt" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
      // A payment may have arrived since the query above.
      if (
        !order ||
        !unpaidStatuses.includes(order.status) ||
        !order.paymentDeadlineAt ||
        order.paymentDeadlineAt > now
      ) {
        return false;
      }
      return applyCancellation(tx, {
        orderId: id,
        from: order.status,
        actor: "system",
        actorLabel: "cron:expire-unpaid-orders",
        eventType: "PAYMENT_EXPIRED",
        now,
      });
    });

    if (changed) {
      cancelled += 1;
      await notifySafely(() => orderNotifications.orderCancelled(id));
    }
  }
  return { cancelled, paidOnCheck, postponed };
}
