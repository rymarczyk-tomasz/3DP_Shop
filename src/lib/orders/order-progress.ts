import { OrderStatus } from "@/generated/prisma/enums";

// The five steps of the progress bar in the account and on the order page (docs/DESIGN.md, section 6):
// Złożone → Opłacone → W realizacji → Wysłane → Dostarczone.

export const progressStepCount = 5;

// How far the order got, by status. Cancelled and refunded orders have no bar.
const reachedByStatus: Partial<Record<OrderStatus, number>> = {
  [OrderStatus.NEW]: 0,
  [OrderStatus.AWAITING_PAYMENT]: 0,
  [OrderStatus.PAID]: 1,
  [OrderStatus.IN_PROGRESS]: 2,
  [OrderStatus.SHIPPED]: 3,
  [OrderStatus.DELIVERED]: 4,
};

// The OrderEvent types that mark each step (src/lib/orders/status.ts writes STATUS_<to>).
const stepEvents: readonly (readonly string[])[] = [
  ["CREATED"],
  ["PAID", "LATE_PAYMENT", "STATUS_PAID"],
  ["STATUS_IN_PROGRESS"],
  ["STATUS_SHIPPED"],
  ["STATUS_DELIVERED"],
];

export type ProgressStep = { done: boolean; date: Date | null };

export type OrderProgress =
  | { kind: "steps"; steps: ProgressStep[] }
  | { kind: "closed"; status: OrderStatus; date: Date | null };

type ProgressInput = {
  status: OrderStatus;
  createdAt: Date;
  paidAt: Date | null;
  events: readonly { type: string; createdAt: Date }[];
};

function firstEventDate(events: ProgressInput["events"], types: readonly string[]): Date | null {
  const dates = events
    .filter((event) => types.includes(event.type))
    .map((event) => event.createdAt.getTime());
  return dates.length > 0 ? new Date(Math.min(...dates)) : null;
}

// Expiry cancels with its own event type (src/lib/orders/expire.ts).
const closingEvents: Partial<Record<OrderStatus, readonly string[]>> = {
  [OrderStatus.CANCELLED]: ["STATUS_CANCELLED", "PAYMENT_EXPIRED"],
  [OrderStatus.REFUNDED]: ["STATUS_REFUNDED"],
};

function lastEventDate(events: ProgressInput["events"], types: readonly string[]): Date | null {
  const dates = events
    .filter((event) => types.includes(event.type))
    .map((event) => event.createdAt.getTime());
  return dates.length > 0 ? new Date(Math.max(...dates)) : null;
}

export function orderProgress({ status, createdAt, paidAt, events }: ProgressInput): OrderProgress {
  const reached = reachedByStatus[status];
  if (reached === undefined) {
    return { kind: "closed", status, date: lastEventDate(events, closingEvents[status] ?? []) };
  }
  const steps = stepEvents.map((types, index) => {
    const done = index <= reached;
    if (!done) return { done, date: null };
    // A step can be skipped (paid straight to shipped): it is done, but has no date.
    const fallback = index === 0 ? createdAt : index === 1 ? paidAt : null;
    return { done, date: firstEventDate(events, types) ?? fallback };
  });
  return { kind: "steps", steps };
}
