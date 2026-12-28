import { NotificationStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { deliver, staleSendingMs, stillTrueWhere } from "@/lib/notifications/orders";

// After this many attempts the row stays FAILED for a person to look at (admin panel, stage 10).
export const maxNotificationAttempts = 6;

const batchSize = 50;

// The retry-post-payment job (docs/ARCHITECTURE.md, section 9). Invoices join it in stage 13.
export async function retryNotifications(
  now = new Date(),
): Promise<{ sent: number; failed: number }> {
  const due = await db.notification.findMany({
    // Rows touched in the last minutes may be in flight right now, so they wait for the next run.
    // SENDING rows that old come from a sender that stopped halfway.
    where: {
      ...stillTrueWhere,
      status: {
        in: [NotificationStatus.PENDING, NotificationStatus.FAILED, NotificationStatus.SENDING],
      },
      attempts: { lt: maxNotificationAttempts },
      updatedAt: { lte: new Date(now.getTime() - staleSendingMs) },
    },
    orderBy: { updatedAt: "asc" },
    take: batchSize,
    select: { dedupeKey: true, orderId: true, kind: true, returnRequestId: true },
  });

  let sent = 0;
  let failed = 0;
  for (const target of due) {
    const result = await deliver(target, now);
    if (result === "sent") sent += 1;
    if (result === "failed") failed += 1;
  }
  return { sent, failed };
}
