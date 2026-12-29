import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus } from "@/generated/prisma/enums";

// Who changes a status. Only the system revives a cancelled order, after a late payment. The
// customer may only cancel.
export type StatusActor = "system" | "admin" | "customer";

// docs/ARCHITECTURE.md, section 4. A paid order is never cancelled, only refunded.
const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
  [OrderStatus.NEW]: [OrderStatus.AWAITING_PAYMENT, OrderStatus.CANCELLED],
  [OrderStatus.AWAITING_PAYMENT]: [OrderStatus.PAID, OrderStatus.CANCELLED],
  [OrderStatus.PAID]: [OrderStatus.IN_PROGRESS, OrderStatus.SHIPPED, OrderStatus.REFUNDED],
  [OrderStatus.IN_PROGRESS]: [OrderStatus.SHIPPED, OrderStatus.REFUNDED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED, OrderStatus.REFUNDED],
  [OrderStatus.DELIVERED]: [OrderStatus.REFUNDED],
  [OrderStatus.CANCELLED]: [OrderStatus.PAID],
  [OrderStatus.REFUNDED]: [],
};

function isSystemOnly(from: OrderStatus, to: OrderStatus): boolean {
  return from === OrderStatus.CANCELLED && to === OrderStatus.PAID;
}

export function canTransition(from: OrderStatus, to: OrderStatus, actor: StatusActor): boolean {
  if (!transitions[from].includes(to)) {
    return false;
  }
  if (actor === "customer") return to === OrderStatus.CANCELLED;
  return actor === "system" || !isSystemOnly(from, to);
}

export function allowedTransitions(from: OrderStatus, actor: StatusActor): OrderStatus[] {
  return transitions[from].filter((to) => canTransition(from, to, actor));
}

// Waiting for payment, so the order may still be cancelled.
export const unpaidStatuses: readonly OrderStatus[] = [
  OrderStatus.NEW,
  OrderStatus.AWAITING_PAYMENT,
];

// Before the parcel: the customer's data can still be put right.
export const correctableStatuses: readonly OrderStatus[] = [
  OrderStatus.NEW,
  OrderStatus.AWAITING_PAYMENT,
  OrderStatus.PAID,
  OrderStatus.IN_PROGRESS,
];

// When the admin may confirm a bank transfer: while the shop waits for it, and after the order
// was cancelled, because the money may come late.
export const transferStatuses: readonly OrderStatus[] = [
  OrderStatus.AWAITING_PAYMENT,
  OrderStatus.CANCELLED,
];

export class OrderTransitionError extends Error {
  constructor(from: OrderStatus, to: OrderStatus, actor: StatusActor) {
    super(`Order status cannot change from ${from} to ${to} (${actor})`);
    this.name = "OrderTransitionError";
  }
}

export type TransitionInput = {
  orderId: string;
  from: OrderStatus;
  to: OrderStatus;
  actor: StatusActor;
  // Recorded in OrderEvent.actor, for example "admin:<user id>". Defaults to the actor.
  actorLabel?: string;
  eventType?: string;
  message?: string;
  data?: Omit<Prisma.OrderUpdateManyMutationInput, "status">;
};

// Changes the status only while the order is still in `from`, so two concurrent changes cannot
// both win. Returns false when the order moved on in the meantime.
export async function transitionOrder(
  tx: Prisma.TransactionClient,
  { orderId, from, to, actor, actorLabel, eventType, message, data }: TransitionInput,
): Promise<boolean> {
  if (!canTransition(from, to, actor)) {
    throw new OrderTransitionError(from, to, actor);
  }

  const { count } = await tx.order.updateMany({
    where: { id: orderId, status: from },
    data: { ...data, status: to },
  });
  if (count === 0) {
    return false;
  }

  await tx.orderEvent.create({
    data: {
      orderId,
      type: eventType ?? `STATUS_${to}`,
      message: message ?? `${from} → ${to}`,
      actor: actorLabel ?? actor,
    },
  });
  return true;
}
