import type { NotificationKind } from "@/generated/prisma/enums";

// Notification.dedupeKey: one e-mail per kind and subject. Order e-mails are keyed by the order,
// return e-mails by the return request, so every request of one order gets its own e-mail.

export function orderNotificationKey(kind: NotificationKind, orderId: string): string {
  return `${kind}:order:${orderId}`;
}

export function returnNotificationKey(kind: NotificationKind, returnRequestId: string): string {
  return `${kind}:return:${returnRequestId}`;
}
