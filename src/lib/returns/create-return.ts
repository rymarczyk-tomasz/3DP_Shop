import { NotificationKind } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { returnNotificationKey } from "@/lib/notifications/keys";
import {
  checkRequestedItems,
  deliveredAtFrom,
  remainingQuantities,
  returnWindow,
} from "@/lib/returns/eligibility";
import type { ReturnRequestData } from "@/lib/validation/returns";

export type CreateReturnError = "not_found" | "window_closed" | "too_many" | "unknown_item";

export type CreateReturnResult =
  { ok: true; id: string; number: number } | { ok: false; error: CreateReturnError };

class Rejection extends Error {
  constructor(readonly code: CreateReturnError) {
    super(code);
  }
}

const returnNotificationKinds = [
  NotificationKind.RETURN_RECEIVED,
  NotificationKind.ADMIN_RETURN_RECEIVED,
] as const;

// Records a withdrawal or a complaint for one order. The caller has already authorised the order
// (session owner or guest token). The order row is locked, so two requests at once cannot report
// more pieces than were ordered. The confirmation e-mails are queued in the same transaction:
// the customer's copy is the confirmation on a durable medium, so it must not get lost.
export async function createReturnRequest(
  orderId: string,
  data: ReturnRequestData,
  now = new Date(),
): Promise<CreateReturnResult> {
  try {
    const created = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          status: true,
          items: { select: { id: true, quantity: true } },
          events: { where: { type: "STATUS_DELIVERED" }, select: { type: true, createdAt: true } },
          returns: { select: { type: true, status: true, items: true } },
        },
      });
      if (!order) throw new Rejection("not_found");

      const window = returnWindow(
        data.type,
        { status: order.status, deliveredAt: deliveredAtFrom(order.events) },
        now,
      );
      if (!window.open) throw new Rejection("window_closed");

      const remaining = remainingQuantities(data.type, order.items, order.returns);
      const check = checkRequestedItems(data.items, remaining);
      if (!check.ok) throw new Rejection(check.reason);

      const request = await tx.returnRequest.create({
        data: { orderId, type: data.type, items: data.items, reason: data.reason },
        select: { id: true, number: true },
      });
      await tx.notification.createMany({
        data: returnNotificationKinds.map((kind) => ({
          dedupeKey: returnNotificationKey(kind, request.id),
          orderId,
          returnRequestId: request.id,
          kind,
        })),
      });
      return request;
    });
    return { ok: true, ...created };
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.code };
    throw error;
  }
}
