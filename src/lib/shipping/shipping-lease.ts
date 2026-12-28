import { randomUUID } from "node:crypto";
import type { OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { readShippingBlock } from "@/lib/orders/refund-state";
import type { NotOrderedScope } from "@/lib/shipping/not-ordered";

// Who may send the parcel of an order right now. Exactly one broker request runs per order, under
// a lease with its own token; meanwhile a number entered by hand is refused. A finished request
// without a clear answer leaves shippingUncertainAt: the broker may be asked again at once, but
// another shipment has to wait. The retry carries the key of the same attempt, so it returns the
// parcel that may already be bought, even when a weight or a setting changed in between.

// The lease is renewed while the request runs, however long the broker takes, so its length only
// decides how soon the order is free after a process that stopped.
export const leaseMs = 2 * 60 * 1000;
export const leaseRenewMs = 30 * 1000;

// How long a number entered by hand is refused after an unclear answer: time to ask again.
const uncertainMs = 5 * 60 * 1000;

export type ShippingLease = {
  orderId: string;
  token: string;
  attemptKey: string;
  uncertainBefore: Date | null;
};

export async function acquireShippingLease(
  orderId: string,
  shippable: readonly OrderStatus[],
): Promise<ShippingLease | "busy" | "not_shippable" | "refund_pending"> {
  return db.$transaction(async (tx) => {
    const [order] = await tx.$queryRaw<
      {
        status: OrderStatus;
        shippingLeaseUntil: Date | null;
        shippingUncertainAt: Date | null;
        shippingAttemptKey: string | null;
      }[]
    >`SELECT "status", "shippingLeaseUntil", "shippingUncertainAt", "shippingAttemptKey" FROM "Order"
      WHERE "id" = ${orderId} FOR UPDATE`;
    if (!order || !shippable.includes(order.status)) return "not_shippable";
    // A full refund is on its way, although the operator has not confirmed it yet.
    const block = await readShippingBlock(tx, orderId);
    if (block) return block === "nothing_left" ? "not_shippable" : block;
    const now = new Date();
    if (order.shippingLeaseUntil && order.shippingLeaseUntil > now) return "busy";
    const token = randomUUID();
    const attemptKey = (order.shippingUncertainAt && order.shippingAttemptKey) || token;
    await tx.order.update({
      where: { id: orderId },
      data: {
        shippingLeaseToken: token,
        shippingLeaseUntil: new Date(now.getTime() + leaseMs),
        // Unclear until proven otherwise: a process that stops halfway cannot say it later.
        shippingUncertainAt: now,
        shippingAttemptKey: attemptKey,
      },
    });
    return { orderId, token, attemptKey, uncertainBefore: order.shippingUncertainAt };
  });
}

function logFailure(what: string, orderId: string, error: unknown) {
  console.error(
    `[shipping] ${what} failed for order ${orderId}`,
    error instanceof Error ? error.name : "unknown",
  );
}

// Keeps the lease alive until the returned function is called. The doubt moves along, so it holds
// its full time after a process that stops.
export function keepShippingLease({ orderId, token }: ShippingLease): () => void {
  const timer = setInterval(() => {
    db.order
      .updateMany({
        where: { id: orderId, shippingLeaseToken: token },
        data: {
          shippingLeaseUntil: new Date(Date.now() + leaseMs),
          shippingUncertainAt: new Date(),
        },
      })
      .catch((error: unknown) => logFailure("lease renewal", orderId, error));
  }, leaseRenewMs);
  return () => clearInterval(timer);
}

// Only the owner's token ends a lease. A request that ordered nothing speaks for itself alone, so
// the doubt left by an earlier one stays; a refused attempt settles both. After a saved shipment
// there is nothing left to end.
export async function endShippingLease(
  { orderId, token, uncertainBefore }: ShippingLease,
  outcome: NotOrderedScope | "uncertain",
): Promise<void> {
  try {
    await db.order.updateMany({
      where: { id: orderId, shippingLeaseToken: token },
      data: {
        ...endedLease,
        shippingUncertainAt: { attempt: null, request: uncertainBefore, uncertain: new Date() }[
          outcome
        ],
      },
    });
  } catch (error) {
    // The lease lapses on its own; the caller's result matters more.
    logFailure("ending the lease", orderId, error);
  }
}

export const endedLease = { shippingLeaseToken: null, shippingLeaseUntil: null };

export function blocksManualShipment(
  order: { shippingLeaseUntil: Date | null; shippingUncertainAt: Date | null },
  now = Date.now(),
): boolean {
  return (
    (order.shippingLeaseUntil !== null && order.shippingLeaseUntil.getTime() > now) ||
    (order.shippingUncertainAt !== null && order.shippingUncertainAt.getTime() > now - uncertainMs)
  );
}
