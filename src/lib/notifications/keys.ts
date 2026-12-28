import type { NotificationKind } from "@/generated/prisma/enums";

// Notification.dedupeKey: one e-mail per kind and subject. Order e-mails are keyed by the order,
// return e-mails by the return request, so every request of one order gets its own e-mail.

export function orderNotificationKey(kind: NotificationKind, orderId: string): string {
  return `${kind}:order:${orderId}`;
}

const parcelMark = ":parcel:";

// One e-mail per parcel, which the key names, so the e-mail can name it too.
export function unrecordedParcelKey(provider: string, externalId: string): string {
  return `ADMIN_UNRECORDED_PARCEL${parcelMark}${provider} ${externalId}`;
}

export function parcelFromKey(dedupeKey: string): string {
  return dedupeKey.slice(dedupeKey.indexOf(parcelMark) + parcelMark.length);
}

export function returnNotificationKey(kind: NotificationKind, returnRequestId: string): string {
  return `${kind}:return:${returnRequestId}`;
}
