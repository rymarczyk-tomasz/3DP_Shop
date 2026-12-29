import { OrderStatus, ReturnStatus, ReturnType } from "@/generated/prisma/enums";
import { addDays, warsawDayKey, warsawDayStart } from "@/lib/warsaw-day";

// Who may report what, and how much (stage 8b-2). Pure functions, so the rules are tested apart
// from the database. The account and the guest order page use the same rules.

export const withdrawalDays = 14;
// TODO(owner): complaint period confirmed with a lawyer (docs/LEGAL-TODO.md, point 12).
export const complaintYears = 2;

const dayMs = 24 * 60 * 60 * 1000;

// Paid and not closed: a cancelled order has nothing to return, a refunded one is settled.
const openStatuses: OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.IN_PROGRESS,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

export type ReturnWindow =
  { open: true; deadline: Date | null } | { open: false; reason: "status" | "expired" };

// deliveredAt: when the order reached DELIVERED (OrderEvent STATUS_DELIVERED). Before delivery a
// customer may withdraw or complain at any time; the period runs from delivery.
export function returnWindow(
  type: ReturnType,
  { status, deliveredAt }: { status: OrderStatus; deliveredAt: Date | null },
  now: Date,
): ReturnWindow {
  if (!openStatuses.includes(status)) return { open: false, reason: "status" };
  if (!deliveredAt) return { open: true, deadline: null };

  const deadline =
    type === ReturnType.WITHDRAWAL
      ? new Date(deliveredAt.getTime() + withdrawalDays * dayMs)
      : addYears(deliveredAt, complaintYears);
  return deadline > now ? { open: true, deadline } : { open: false, reason: "expired" };
}

export type ReportWindow =
  // late: a withdrawal after its 14 days.
  | { open: true; deadline: Date | null; late: boolean }
  | { open: false; reason: "status" | "expired" };

// What the shop accepts. A withdrawal after its period is recorded all the same, marked as late,
// for as long as a complaint is possible: the shop's date of delivery may be wrong, and the
// customer has to be able to make the statement. The owner decides about it in the panel.
export function reportWindow(
  type: ReturnType,
  order: { status: OrderStatus; deliveredAt: Date | null },
  now: Date,
): ReportWindow {
  if (type === ReturnType.WITHDRAWAL && order.deliveredAt) {
    const longest = returnWindow(ReturnType.COMPLAINT, order, now);
    if (!longest.open) return longest;
    const deadline = lastWithdrawalMoment(order.deliveredAt);
    return { open: true, deadline, late: now > deadline };
  }
  const window = returnWindow(type, order, now);
  return window.open ? { ...window, late: false } : window;
}

// The day the 14 days ended, for a withdrawal made after it; null for one made in time.
export function lateWithdrawalAfter(
  request: { type: ReturnType; createdAt: Date },
  deliveredAt: Date | null,
): Date | null {
  if (request.type !== ReturnType.WITHDRAWAL || !deliveredAt) return null;
  const deadline = lastWithdrawalMoment(deliveredAt);
  return request.createdAt > deadline ? deadline : null;
}

// The end of the 14th Polish calendar day after the delivery, so nobody is late on the day the
// form names.
const lastWithdrawalMoment = (deliveredAt: Date) =>
  new Date(warsawDayStart(addDays(warsawDayKey(deliveredAt), withdrawalDays + 1)).getTime() - 1);

// Something is still left to report within an open period.
export function canReport(
  form: {
    windows: Record<ReturnType, ReportWindow>;
    items: readonly { remaining: Record<ReturnType, number> }[];
  },
  type: ReturnType,
): boolean {
  return form.windows[type].open && form.items.some((item) => item.remaining[type] > 0);
}

function addYears(date: Date, years: number): Date {
  const next = new Date(date);
  next.setUTCFullYear(next.getUTCFullYear() + years);
  return next;
}

export type ReturnedItem = { orderItemId: string; quantity: number };

type PreviousRequest = { type: ReturnType; status: ReturnStatus; items: unknown };

// ReturnRequest.items as the shop saved it.
export function readReturnedItems(items: unknown): ReturnedItem[] {
  return isReturnedItems(items) ? items : [];
}

function isReturnedItems(value: unknown): value is ReturnedItem[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ReturnedItem).orderItemId === "string" &&
        Number.isInteger((item as ReturnedItem).quantity),
    )
  );
}

// How many of each order line may still be reported with this type. Rejected requests do not
// count; a withdrawal and a complaint of the same item are separate matters.
export function remainingQuantities(
  type: ReturnType,
  orderItems: readonly { id: string; quantity: number }[],
  previous: readonly PreviousRequest[],
): Map<string, number> {
  const remaining = new Map(orderItems.map((item) => [item.id, item.quantity]));
  for (const request of previous) {
    if (request.type !== type || request.status === ReturnStatus.REJECTED) continue;
    for (const item of readReturnedItems(request.items)) {
      const left = remaining.get(item.orderItemId);
      if (left !== undefined) remaining.set(item.orderItemId, Math.max(left - item.quantity, 0));
    }
  }
  return remaining;
}

export type ItemsCheck = { ok: true } | { ok: false; reason: "unknown_item" | "too_many" };

export function checkRequestedItems(
  requested: readonly ReturnedItem[],
  remaining: ReadonlyMap<string, number>,
): ItemsCheck {
  const totals = new Map<string, number>();
  for (const item of requested) {
    if (!remaining.has(item.orderItemId)) return { ok: false, reason: "unknown_item" };
    totals.set(item.orderItemId, (totals.get(item.orderItemId) ?? 0) + item.quantity);
  }
  for (const [id, quantity] of totals) {
    if (quantity > (remaining.get(id) ?? 0)) return { ok: false, reason: "too_many" };
  }
  return { ok: true };
}

// The date the order reached DELIVERED, from its events.
export function deliveredAtFrom(events: readonly { type: string; createdAt: Date }[]): Date | null {
  const dates = events
    .filter((event) => event.type === "STATUS_DELIVERED")
    .map((event) => event.createdAt.getTime());
  return dates.length > 0 ? new Date(Math.min(...dates)) : null;
}
