import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { notifySafely, orderNotifications } from "@/lib/notifications/orders";
import { releaseDiscountRedemption } from "@/lib/orders/discount-redemption";
import { transitionOrder } from "@/lib/orders/status";

const batchSize = 100;

const unpaid: OrderStatus[] = [OrderStatus.NEW, OrderStatus.AWAITING_PAYMENT];

// Cancels orders past their payment deadline, frees the discount code and tells the customer.
// Each order has its own transaction, so a run that stops halfway is simply continued next time.
export async function expireUnpaidOrders(now = new Date()): Promise<{ cancelled: number }> {
  const due = await db.order.findMany({
    where: { status: { in: unpaid }, paymentDeadlineAt: { lte: now } },
    orderBy: { paymentDeadlineAt: "asc" },
    take: batchSize,
    select: { id: true },
  });

  let cancelled = 0;
  for (const { id } of due) {
    const changed = await db.$transaction(async (tx) => {
      const [order] = await tx.$queryRaw<{ status: OrderStatus; paymentDeadlineAt: Date | null }[]>`
        SELECT "status", "paymentDeadlineAt" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
      // A payment may have arrived since the query above.
      if (
        !order ||
        !unpaid.includes(order.status) ||
        !order.paymentDeadlineAt ||
        order.paymentDeadlineAt > now
      ) {
        return false;
      }
      await transitionOrder(tx, {
        orderId: id,
        from: order.status,
        to: OrderStatus.CANCELLED,
        actor: "system",
        actorLabel: "cron:expire-unpaid-orders",
        eventType: "PAYMENT_EXPIRED",
      });
      await tx.payment.updateMany({
        where: { orderId: id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED },
      });
      await releaseDiscountRedemption(tx, id, now);
      return true;
    });

    if (changed) {
      cancelled += 1;
      await notifySafely(() => orderNotifications.orderCancelled(id));
    }
  }
  return { cancelled };
}
