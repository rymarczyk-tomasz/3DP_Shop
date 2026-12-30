import { OrderStatus } from "@/generated/prisma/enums";
import {
  chartDays,
  dashboardPeriod,
  salesSummary,
  shortCustomerName,
  toPrintRows,
} from "@/lib/admin/dashboard-stats";
import { listOpenReturns } from "@/lib/admin/returns";
import { countPendingReviews } from "@/lib/admin/reviews";
import { salesByDay } from "@/lib/admin/sales";
import { netSalesOf } from "@/lib/admin/sales-figures";
import { getShopAlerts } from "@/lib/alerts/current";
import { db } from "@/lib/db";
import { unrefundedItems } from "@/lib/orders/refund-state";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import {
  parcelProblemOf,
  parcelProblemSelect,
  parcelProblemWhere,
} from "@/lib/shipping/parcel-problem";
import type { Dashboard, ParcelToCheck } from "@/lib/types/admin";

const recentOrdersLimit = 5;
const openReturnsLimit = 5;
const parcelsLimit = 5;

// Paid and not yet sent (docs/ARCHITECTURE.md, "Do wydrukowania").
const awaitingDispatch = [OrderStatus.PAID, OrderStatus.IN_PROGRESS];

// The counter next to "Zamówienia" in the menu: paid orders waiting for the owner.
export function countPaidOrders(): Promise<number> {
  return db.order.count({ where: { status: OrderStatus.PAID } });
}

async function listParcelsToCheck(now: Date): Promise<ParcelToCheck[]> {
  const orders = await db.order.findMany({
    where: parcelProblemWhere(now),
    orderBy: { shipment: { statusChangedAt: "asc" } },
    select: { number: true, status: true, shipment: { select: parcelProblemSelect } },
  });
  return orders.flatMap(({ number, status, shipment }) => {
    const problem = parcelProblemOf({ status, shipment }, now);
    return problem && shipment ? [{ number, problem, since: shipment.statusChangedAt }] : [];
  });
}

export async function getDashboard(now = new Date()): Promise<Dashboard> {
  const [
    salesDays,
    toShipCount,
    transfersToConfirmCount,
    openOrders,
    recent,
    openReturns,
    parcels,
    alerts,
    pendingReviews,
  ] = await Promise.all([
    salesByDay(dashboardPeriod(now)),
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
    listParcelsToCheck(now),
    getShopAlerts(now),
    countPendingReviews(),
  ]);

  // Pieces that are refunded, or about to be, need no printing.
  const toPrint = openOrders.flatMap(({ items, refunds: ofOrder }) =>
    unrefundedItems(items, ofOrder),
  );

  return {
    sales: salesSummary(salesDays),
    dailySales: salesDays
      .slice(-chartDays)
      .map((sales) => ({ day: sales.day, gross: netSalesOf(sales) })),
    toShipCount,
    transfersToConfirmCount,
    toPrint: toPrintRows(toPrint),
    openReturns: { total: openReturns.length, rows: openReturns.slice(0, openReturnsLimit) },
    recentOrders: recent.map((order) => ({
      ...order,
      customerName: shortCustomerName(order.customerName),
    })),
    parcels: { total: parcels.length, rows: parcels.slice(0, parcelsLimit) },
    alerts,
    pendingReviews,
  };
}
