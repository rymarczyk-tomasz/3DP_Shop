import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import {
  dailySales,
  salesSummary,
  salesWindowDays,
  shortCustomerName,
  toPrintRows,
} from "@/lib/admin/dashboard-stats";
import { db } from "@/lib/db";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import type { Dashboard } from "@/lib/types/admin";

const dayMs = 24 * 60 * 60 * 1000;
const recentOrdersLimit = 5;

// Paid and not yet sent (docs/ARCHITECTURE.md, "Do wydrukowania").
const awaitingDispatch = [OrderStatus.PAID, OrderStatus.IN_PROGRESS];

// The counter next to "Zamówienia" in the menu: paid orders waiting for the owner.
export function countPaidOrders(): Promise<number> {
  return db.order.count({ where: { status: OrderStatus.PAID } });
}

export async function getDashboard(now = new Date()): Promise<Dashboard> {
  // Two windows of 30 days: the current one and the one it is compared with.
  const since = new Date(now.getTime() - 2 * salesWindowDays * dayMs);
  const [paidOrders, refunds, toShipCount, transfersToConfirmCount, openItems, recent] =
    await Promise.all([
      db.order.findMany({
        where: { paidAt: { gte: since, lt: now } },
        select: { paidAt: true, totalGross: true },
      }),
      db.refund.findMany({
        where: { status: PaymentStatus.SUCCEEDED, createdAt: { gte: since, lt: now } },
        select: { createdAt: true, amountGross: true },
      }),
      db.order.count({ where: { status: { in: awaitingDispatch } } }),
      db.order.count({
        where: {
          status: OrderStatus.AWAITING_PAYMENT,
          payments: { some: { provider: manualPaymentProviderId } },
        },
      }),
      db.orderItem.findMany({
        where: { order: { status: { in: awaitingDispatch } } },
        orderBy: { order: { createdAt: "desc" } },
        select: { sku: true, name: true, quantity: true },
      }),
      db.order.findMany({
        orderBy: { createdAt: "desc" },
        take: recentOrdersLimit,
        select: {
          number: true,
          customerName: true,
          createdAt: true,
          totalGross: true,
          paymentMethod: true,
          status: true,
        },
      }),
    ]);

  const paid = paidOrders.flatMap(({ paidAt, totalGross }) =>
    paidAt ? [{ at: paidAt, gross: totalGross }] : [],
  );
  const refunded = refunds.map(({ createdAt, amountGross }) => ({
    at: createdAt,
    gross: amountGross,
  }));

  return {
    sales: salesSummary(paid, refunded, now),
    dailySales: dailySales(
      [...paid, ...refunded.map(({ at, gross }) => ({ at, gross: -gross }))],
      now,
    ),
    toShipCount,
    transfersToConfirmCount,
    toPrint: toPrintRows(openItems),
    recentOrders: recent.map((order) => ({
      ...order,
      customerName: shortCustomerName(order.customerName),
    })),
  };
}
