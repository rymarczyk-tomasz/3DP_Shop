import type { Prisma } from "@/generated/prisma/client";
import { NotificationKind, NotificationStatus, OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { staleSendingMs } from "@/lib/notifications/orders";

type EmailOrder = { id: string; status: OrderStatus; anonymizedAt: Date | null };

const emailSelect = {
  id: true,
  kind: true,
  attempts: true,
  updatedAt: true,
  dedupeKey: true,
  orderId: true,
  returnRequestId: true,
} satisfies Prisma.NotificationSelect;

// E-mails of one order that did not go out: refused by the mail server, or left behind by a
// process that stopped halfway. The panel lists exactly what "Wyślij ponownie" accepts.
export async function findFailedOrderEmails(order: EmailOrder, now = new Date()) {
  // Nothing can be delivered to a removed address.
  if (order.anonymizedAt) return [];
  return db.notification.findMany({
    where: {
      orderId: order.id,
      OR: [
        { status: NotificationStatus.FAILED },
        {
          status: { in: [NotificationStatus.PENDING, NotificationStatus.SENDING] },
          updatedAt: { lt: new Date(now.getTime() - staleSendingMs) },
        },
      ],
      // A late payment brought the order back, so "Anulowane" would no longer be true.
      ...(order.status === OrderStatus.CANCELLED
        ? {}
        : { kind: { not: NotificationKind.ORDER_CANCELLED } }),
    },
    orderBy: { createdAt: "asc" },
    select: emailSelect,
  });
}
