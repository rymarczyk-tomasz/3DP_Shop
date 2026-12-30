import { ReturnType, type OrderStatus } from "@/generated/prisma/enums";
import { orderProgress, type OrderProgress } from "@/lib/orders/order-progress";
import { deliveredAtFrom, reportWindow } from "@/lib/returns/eligibility";
import { db } from "@/lib/db";
import { customerInvoices, type CustomerInvoice } from "@/lib/invoices/customer-invoices";
import { readOrderAccessToken } from "@/lib/orders/access-token";
import { orderPagePath } from "@/lib/orders/order-path";
import { parcelTracking, type ParcelTracking } from "@/lib/orders/parcel-tracking";
import { unpaidStatuses } from "@/lib/orders/status";
import { formatAddress } from "@/lib/shipping/address";
import type { PostalAddress } from "@/lib/shipping/types";
import { loadReviewLinks } from "@/lib/reviews/order-reviews";
import type { OrderReviewLinks } from "@/lib/types/reviews";

export const accountOrdersPageSize = 10;

export type AccountOrder = {
  number: number;
  createdAt: Date;
  totalGross: number;
  status: OrderStatus;
  progress: OrderProgress;
  items: { name: string; quantity: number; lineTotalGross: number }[];
  shippingName: string;
  // "Paczkomat WAW01M, ul. …" or the courier address.
  deliveryLine: string | null;
  tracking: ParcelTracking | null;
  // Only while the order waits for payment, for "Przejdź do płatności".
  paymentPath: string | null;
  // Not paid yet, so the customer may still cancel it.
  canCancel: boolean;
  canReorder: boolean;
  // The shop still takes the statement (the form checks quantities).
  canWithdraw: boolean;
  canComplain: boolean;
  invoices: CustomerInvoice[];
  reviewLinks: OrderReviewLinks | null;
};

type StoredPickupPoint = { id?: string; name?: string; address?: Partial<PostalAddress> };

// The customer's own orders only: the filter is the user id from the session.
export async function listAccountOrders(
  userId: string,
  page: number,
  now = new Date(),
): Promise<{ orders: AccountOrder[]; hasMore: boolean }> {
  const rows = await db.order.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * accountOrdersPageSize,
    // One extra row tells whether there is a next page.
    take: accountOrdersPageSize + 1,
    select: {
      id: true,
      number: true,
      createdAt: true,
      totalGross: true,
      status: true,
      paidAt: true,
      shippingName: true,
      shippingAddress: true,
      pickupPoint: true,
      accessTokenEncrypted: true,
      accessTokenExpiresAt: true,
      items: {
        orderBy: { id: "asc" },
        select: { name: true, quantity: true, lineTotalGross: true, productId: true },
      },
      invoices: customerInvoices,
      events: { select: { type: true, createdAt: true } },
      shipment: { select: { trackingNumber: true, trackingUrl: true } },
    },
  });

  const reviewLinks = await loadReviewLinks(rows.map(({ id }) => id));
  const orders = rows.slice(0, accountOrdersPageSize).map((row): AccountOrder => {
    const point = row.pickupPoint as StoredPickupPoint | null;
    const pointAddress = formatAddress(point?.address);
    const deliveryLine = point?.name
      ? [point.name, pointAddress].filter(Boolean).join(", ")
      : formatAddress(row.shippingAddress as Partial<PostalAddress> | null);
    const token = unpaidStatuses.includes(row.status) ? readOrderAccessToken(row, now) : null;
    const deliveredAt = deliveredAtFrom(row.events);
    const reports = (type: ReturnType) =>
      reportWindow(type, { status: row.status, deliveredAt }, now).open;

    return {
      number: row.number,
      createdAt: row.createdAt,
      totalGross: row.totalGross,
      status: row.status,
      progress: orderProgress(row),
      items: row.items.map(({ name, quantity, lineTotalGross }) => ({
        name,
        quantity,
        lineTotalGross,
      })),
      shippingName: row.shippingName,
      deliveryLine,
      tracking: parcelTracking(row.shipment),
      paymentPath: token ? orderPagePath(token) : null,
      canCancel: unpaidStatuses.includes(row.status),
      canReorder: row.items.some((item) => item.productId !== null),
      canWithdraw: reports(ReturnType.WITHDRAWAL),
      canComplain: reports(ReturnType.COMPLAINT),
      invoices: row.invoices,
      reviewLinks: reviewLinks.get(row.id) ?? null,
    };
  });

  return { orders, hasMore: rows.length > accountOrdersPageSize };
}
