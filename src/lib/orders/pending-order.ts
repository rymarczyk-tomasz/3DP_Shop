import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { orderPagePath } from "@/lib/orders/access-token";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { isPendingOrderShown, pendingOrderCookieConfig } from "@/lib/orders/pending-order-cookie";

export type PendingOrderBanner =
  | { kind: "show"; number: number; href: string }
  // A cookie is there, but its order no longer waits: the page asks for it to be removed.
  | { kind: "stale" }
  | { kind: "none" };

// For the cart and checkout pages. The token goes through the same check as the order link
// (format, hash lookup, constant-time compare, expiry).
export async function loadPendingOrderBanner(now = new Date()): Promise<PendingOrderBanner> {
  const token = (await cookies()).get(pendingOrderCookieConfig().name)?.value;
  if (!token) {
    return { kind: "none" };
  }
  const orderId = await findOrderIdByAccessToken(token, now);
  const order = orderId
    ? await db.order.findUnique({
        where: { id: orderId },
        select: { number: true, status: true, paymentMethod: true, paymentDeadlineAt: true },
      })
    : null;
  if (!order || !isPendingOrderShown(order, now)) {
    return { kind: "stale" };
  }
  return { kind: "show", number: order.number, href: orderPagePath(token) };
}
