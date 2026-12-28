import { ReturnStatus, ReturnType } from "@/generated/prisma/enums";
import { addDays, daysBetween, warsawDayKey } from "@/lib/warsaw-day";

// By when the shop has to act on a request. TODO(owner): the rules are to be confirmed by a lawyer
// (docs/LEGAL-TODO.md, point 12). Pure functions, shared by the lists and the dashboard.

// A withdrawal: the refund within 14 days of receiving the statement. A complaint: the answer
// within 14 days of receiving it.
export const returnDeadlineDays = 14;
// A deadline this close, or closer, is highlighted.
export const closeDeadlineDays = 3;

export type ReturnDeadline =
  | { kind: "refund" | "reply"; day: string }
  // The refund waits for the goods or for a proof that they were sent.
  | { kind: "held" };

export type DeadlineInput = {
  type: ReturnType;
  status: ReturnStatus;
  createdAt: Date;
  refundHeldAt: Date | null;
  returnEvidenceAt: Date | null;
};

export function returnDeadline(request: DeadlineInput): ReturnDeadline | null {
  const open = request.status === ReturnStatus.NEW || request.status === ReturnStatus.ACCEPTED;
  if (!open) return null;
  // The day of the statement itself does not count.
  const day = addDays(warsawDayKey(request.createdAt), returnDeadlineDays);
  if (request.type === ReturnType.COMPLAINT) {
    return request.status === ReturnStatus.NEW ? { kind: "reply", day } : null;
  }
  if (!request.refundHeldAt) return { kind: "refund", day };
  if (!request.returnEvidenceAt) return { kind: "held" };
  // Held past the 14 days: the money is due as soon as the reason to hold it is gone.
  const evidenceDay = warsawDayKey(request.returnEvidenceAt);
  return { kind: "refund", day: evidenceDay > day ? evidenceDay : day };
}

export type DeadlineUrgency = "overdue" | "close" | "later";

export function deadlineUrgency(day: string, now: Date): DeadlineUrgency {
  const left = daysBetween(warsawDayKey(now), day);
  if (left < 0) return "overdue";
  return left <= closeDeadlineDays ? "close" : "later";
}

// Closest deadline first; held requests and those without a date after them, oldest first.
export function compareByDeadline(a: DeadlineInput, b: DeadlineInput): number {
  const day = (request: DeadlineInput) => {
    const deadline = returnDeadline(request);
    return deadline && "day" in deadline ? deadline.day : "9999-12-31";
  };
  return day(a).localeCompare(day(b)) || a.createdAt.getTime() - b.createdAt.getTime();
}
