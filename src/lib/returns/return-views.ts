import { randomUUID } from "node:crypto";
import { ReturnStatus, ReturnType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { unpaidStatuses } from "@/lib/orders/status";
import {
  deliveredAtFrom,
  remainingQuantities,
  reportWindow,
  type ReportWindow,
} from "@/lib/returns/eligibility";

const returnTypes = [ReturnType.WITHDRAWAL, ReturnType.COMPLAINT] as const;

export type ReturnFormData = {
  orderNumber: number;
  orderedAt: Date;
  customerName: string;
  // Not paid yet: there is nothing to withdraw from, the order can be cancelled.
  unpaid: boolean;
  // Sent back with the request, so a repeated one is recorded once.
  requestKey: string;
  items: { id: string; name: string; quantity: number; remaining: Record<ReturnType, number> }[];
  windows: Record<ReturnType, ReportWindow>;
};

// What the return form shows for one order the caller has already authorised.
export async function loadReturnFormData(
  orderId: string,
  now = new Date(),
): Promise<ReturnFormData | null> {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      number: true,
      createdAt: true,
      customerName: true,
      status: true,
      items: { orderBy: { id: "asc" }, select: { id: true, name: true, quantity: true } },
      events: { where: { type: "STATUS_DELIVERED" }, select: { type: true, createdAt: true } },
      returns: { select: { type: true, status: true, items: true } },
    },
  });
  if (!order) return null;

  const deliveredAt = deliveredAtFrom(order.events);
  const remaining = Object.fromEntries(
    returnTypes.map((type) => [type, remainingQuantities(type, order.items, order.returns)]),
  ) as Record<ReturnType, Map<string, number>>;

  return {
    orderNumber: order.number,
    orderedAt: order.createdAt,
    customerName: order.customerName,
    unpaid: unpaidStatuses.includes(order.status),
    requestKey: randomUUID(),
    items: order.items.map((item) => ({
      ...item,
      remaining: {
        WITHDRAWAL: remaining.WITHDRAWAL.get(item.id) ?? 0,
        COMPLAINT: remaining.COMPLAINT.get(item.id) ?? 0,
      },
    })),
    windows: {
      WITHDRAWAL: reportWindow(ReturnType.WITHDRAWAL, { status: order.status, deliveredAt }, now),
      COMPLAINT: reportWindow(ReturnType.COMPLAINT, { status: order.status, deliveredAt }, now),
    },
  };
}

// Something is still left to report within an open period.
export function canReport(form: ReturnFormData, type: ReturnType): boolean {
  return form.windows[type].open && form.items.some((item) => item.remaining[type] > 0);
}

export type AccountReturn = {
  number: number;
  orderNumber: number;
  type: ReturnType;
  status: ReturnStatus;
  createdAt: Date;
};

// The customer's own requests: filtered by the order owner from the session.
export async function listAccountReturns(userId: string): Promise<AccountReturn[]> {
  const rows = await db.returnRequest.findMany({
    where: { order: { userId } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      number: true,
      type: true,
      status: true,
      createdAt: true,
      order: { select: { number: true } },
    },
  });
  return rows.map(({ order, ...row }) => ({ ...row, orderNumber: order.number }));
}
