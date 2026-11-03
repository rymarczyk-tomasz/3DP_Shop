import { NotificationStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { deliverNotification } from "@/lib/notifications/orders";

// After this many attempts the row stays FAILED for a person to look at (admin panel, stage 10).
export const maxNotificationAttempts = 6;

// Leaves e-mails that are being sent right now alone.
const settleMs = 2 * 60 * 1000;
const batchSize = 50;

// The retry-post-payment job (docs/ARCHITECTURE.md, section 9). Invoices join it in stage 13.
export async function retryNotifications(
  now = new Date(),
): Promise<{ sent: number; failed: number }> {
  const due = await db.notification.findMany({
    where: {
      status: { in: [NotificationStatus.PENDING, NotificationStatus.FAILED] },
      attempts: { lt: maxNotificationAttempts },
      updatedAt: { lte: new Date(now.getTime() - settleMs) },
    },
    orderBy: { updatedAt: "asc" },
    take: batchSize,
    select: { orderId: true, kind: true },
  });

  let sent = 0;
  let failed = 0;
  for (const { orderId, kind } of due) {
    const result = await deliverNotification(orderId, kind);
    if (result === "sent") sent += 1;
    if (result === "failed") failed += 1;
  }
  return { sent, failed };
}
