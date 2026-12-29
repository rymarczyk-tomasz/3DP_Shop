import { packedStatuses } from "@/lib/admin/available-order-actions";
import { db } from "@/lib/db";
import { unrefundedItems } from "@/lib/orders/refund-state";
import { formatAddress } from "@/lib/shipping/address";
import type { PostalAddress } from "@/lib/shipping/types";

export type PackingSlip = {
  number: number;
  createdAt: Date;
  shippingName: string;
  recipient: string;
  // Name and address of the locker, or the address of the recipient.
  destination: string[];
  items: { id: string; name: string; sku: string; quantity: number }[];
  hasRefunds: boolean;
};

type StoredPoint = { name?: string; address?: Partial<PostalAddress> };

// What goes into the parcel, without prices: refunded pieces stay in the shop. Null once the
// customer's data is gone or there is nothing to pack.
export async function getPackingSlip(number: number): Promise<PackingSlip | null> {
  const order = await db.order.findUnique({
    where: { number },
    select: {
      createdAt: true,
      status: true,
      anonymizedAt: true,
      customerName: true,
      shippingName: true,
      shippingAddress: true,
      pickupPoint: true,
      items: {
        orderBy: { id: "asc" },
        select: { id: true, name: true, sku: true, quantity: true },
      },
      refunds: { select: { items: true, status: true } },
    },
  });
  if (!order || order.anonymizedAt || !packedStatuses.includes(order.status)) return null;
  const point = order.pickupPoint as StoredPoint | null;
  const address = point?.name ? point.address : order.shippingAddress;
  const items = unrefundedItems(order.items, order.refunds);
  if (items.length === 0) return null;
  const pieces = (list: readonly { quantity: number }[]) =>
    list.reduce((sum, { quantity }) => sum + quantity, 0);
  return {
    number,
    createdAt: order.createdAt,
    shippingName: order.shippingName,
    recipient: order.customerName,
    destination: [point?.name, formatAddress(address as Partial<PostalAddress> | null)].flatMap(
      (line) => line ?? [],
    ),
    items,
    hasRefunds: pieces(items) < pieces(order.items),
  };
}
