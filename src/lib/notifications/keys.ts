import type { NotificationKind } from "@/generated/prisma/enums";
import { asInvoiceProblem, type InvoiceProblem } from "@/lib/invoices/types";

// Notification.dedupeKey: one e-mail per kind and subject. Order e-mails are keyed by the order,
// return e-mails by the return request, so every request of one order gets its own e-mail.

export function orderNotificationKey(kind: NotificationKind, orderId: string): string {
  return `${kind}:order:${orderId}`;
}

const resentMark = ":again:";

// The same e-mail once more after the address was corrected. `correction` names the change, so the
// parts read by the functions below stay where they are.
export function resentNotificationKey(dedupeKey: string, correction: string): string {
  return `${firstNotificationKey(dedupeKey)}${resentMark}${correction}`;
}

export const firstNotificationKey = (dedupeKey: string) => dedupeKey.split(resentMark)[0] ?? "";

const parcelMark = ":parcel:";

// One e-mail per parcel, which the key names, so the e-mail can name it too.
export function unrecordedParcelKey(provider: string, externalId: string): string {
  return `ADMIN_UNRECORDED_PARCEL${parcelMark}${provider} ${externalId}`;
}

export function parcelFromKey(dedupeKey: string): string {
  return dedupeKey.slice(dedupeKey.indexOf(parcelMark) + parcelMark.length);
}

// Why the owner has to look at a refund. Each problem of one refund is reported once.
export const refundProblems = [
  // The operator refused it, so the customer still waits for the money.
  "failed",
  // Several calls to the operator brought no answer.
  "not_sent",
  // Refused after a call without an answer: only the operator's panel tells what happened.
  "doubtful",
  // The money went out although the refund was recorded as failed.
  "paid_after_failure",
  // The same happened while this other refund was waiting or already at the operator.
  "conflict",
] as const;

export type RefundProblem = (typeof refundProblems)[number];

export function refundNotificationKey(
  kind: NotificationKind,
  refundId: string,
  // "whole": this refund closed the order. Kept in the key, because a later refund may close an
  // order whose earlier e-mail is still waiting to be sent.
  detail?: RefundProblem | "whole",
): string {
  return `${kind}:refund:${refundId}${detail ? `:${detail}` : ""}`;
}

export function refundFromKey(dedupeKey: string): {
  refundId: string;
  problem?: RefundProblem;
  whole: boolean;
} {
  const [, , refundId = "", detail] = dedupeKey.split(":");
  return {
    refundId,
    problem: refundProblems.find((value) => value === detail),
    whole: detail === "whole",
  };
}

export function invoiceNotificationKey(
  kind: NotificationKind,
  invoiceId: string,
  problem?: InvoiceProblem,
): string {
  return `${kind}:invoice:${invoiceId}${problem ? `:${problem}` : ""}`;
}

export function invoiceFromKey(dedupeKey: string): {
  invoiceId: string;
  problem: InvoiceProblem | null;
} {
  const [, , invoiceId = "", problem] = dedupeKey.split(":");
  return { invoiceId, problem: asInvoiceProblem(problem) };
}

export function returnNotificationKey(kind: NotificationKind, returnRequestId: string): string {
  return `${kind}:return:${returnRequestId}`;
}
