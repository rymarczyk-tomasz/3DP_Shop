import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import {
  dailySales,
  salesSummary,
  salesWindowStarts,
  shortCustomerName,
  toPrintRows,
} from "@/lib/admin/dashboard-stats";
import { listOpenReturns } from "@/lib/admin/returns";
import { db } from "@/lib/db";
import { refundedQuantities } from "@/lib/orders/refund-state";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import type { Dashboard } from "@/lib/types/admin";

const recentOrdersLimit = 5;
const openReturnsLimit = 5;

// Paid and not yet sent (docs/ARCHITECTURE.md, "Do wydrukowania").
const awaitingDispatch = [OrderStatus.PAID, OrderStatus.IN_PROGRESS];

// The counter next to "Zamówienia" in the menu: paid orders waiting for the owner.
export function countPaidOrders(): Promise<number> {
  return db.order.count({ where: { status: OrderStatus.PAID } });
}

export async function getDashboard(now = new Date()): Promise<Dashboard> {
  // Two windows of 30 Polish calendar days: the current one and the one it is compared with.
  const since = salesWindowStarts(now).previous;
  const [
    paidOrders,
    refunds,
    toShipCount,
    transfersToConfirmCount,
    openOrders,
    recent,
    openReturns,
  ] = await Promise.all([
    db.order.findMany({
      where: { paidAt: { gte: since, lt: now } },
      select: { paidAt: true, totalGross: true },
    }),
    // By the day the money went out. A second payment sent back was never counted as a sale.
    db.refund.findMany({
      where: {
        status: PaymentStatus.SUCCEEDED,
        overpayment: false,
        settledAt: { gte: since, lte: now },
      },
      select: { settledAt: true, amountGross: true },
    }),
    db.order.count({ where: { status: { in: awaitingDispatch } } }),
    db.order.count({
      where: {
        status: OrderStatus.AWAITING_PAYMENT,
        payments: { some: { provider: manualPaymentProviderId } },
      },
    }),
    db.order.findMany({
      where: { status: { in: awaitingDispatch } },
      orderBy: { createdAt: "desc" },
      select: {
        items: { select: { id: true, sku: true, name: true, quantity: true } },
        refunds: { select: { items: true, status: true } },
      },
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
    listOpenReturns(now),
  ]);

  const paid = paidOrders.flatMap(({ paidAt, totalGross }) =>
    paidAt ? [{ at: paidAt, gross: totalGross }] : [],
  );
  const refunded = refunds.flatMap(({ settledAt, amountGross }) =>
    settledAt ? [{ at: settledAt, gross: amountGross }] : [],
  );

  // Pieces that are refunded, or about to be, need no printing.
  const toPrint = openOrders.flatMap(({ items, refunds: ofOrder }) => {
    const gone = refundedQuantities(ofOrder);
    return items
      .map((item) => ({ ...item, quantity: item.quantity - (gone.get(item.id) ?? 0) }))
      .filter(({ quantity }) => quantity > 0);
  });

  return {
    sales: salesSummary(paid, refunded, now),
    dailySales: dailySales(
      [...paid, ...refunded.map(({ at, gross }) => ({ at, gross: -gross }))],
      now,
    ),
    toShipCount,
    transfersToConfirmCount,
    toPrint: toPrintRows(toPrint),
    openReturns: { total: openReturns.length, rows: openReturns.slice(0, openReturnsLimit) },
    recentOrders: recent.map((order) => ({
      ...order,
      customerName: shortCustomerName(order.customerName),
    })),
  };
}
