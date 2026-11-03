import { db } from "@/lib/db";
import type { OrderEmailData, ShipmentEmailData } from "@/lib/email/order-emails";
import { orderPagePath, readOrderAccessToken } from "@/lib/orders/access-token";
import { getBankTransferDetails } from "@/lib/payments/bank-transfer";
import { absoluteUrl } from "@/lib/seo/site";
import type { PostalAddress } from "@/lib/shipping/types";

export type OrderEmailContext = {
  order: OrderEmailData;
  email: string;
  shipment: ShipmentEmailData | null;
};

type StoredAddress = Partial<PostalAddress>;
type StoredPickupPoint = { name?: string; address?: StoredAddress };

export function formatAddress(address: StoredAddress | null | undefined): string | null {
  if (!address?.street || !address.postalCode || !address.city) {
    return null;
  }
  return `${address.street}, ${address.postalCode} ${address.city}`;
}

// Everything the order e-mails show, read fresh for every attempt so a retry sends current data.
export async function loadOrderEmailContext(orderId: string): Promise<OrderEmailContext> {
  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      items: { orderBy: { id: "asc" } },
      shipment: { select: { trackingNumber: true, trackingUrl: true } },
    },
  });

  const pickupPoint = order.pickupPoint as StoredPickupPoint | null;
  const pickupAddress = formatAddress(pickupPoint?.address);
  const deliveryTo =
    pickupPoint?.name && pickupAddress
      ? `${pickupPoint.name}, ${pickupAddress}`
      : formatAddress(order.shippingAddress as StoredAddress | null);
  const token = readOrderAccessToken(order);

  return {
    email: order.email,
    shipment: order.shipment,
    order: {
      number: order.number,
      customerName: order.customerName,
      items: order.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        lineGross: item.unitGross * item.quantity,
      })),
      itemsGross: order.itemsGross,
      discountGross: order.discountGross,
      discountCode: order.discountCode,
      shippingName: order.shippingName,
      shippingGross: order.shippingGross,
      deliveryTo,
      totalGross: order.totalGross,
      estimatedDispatchDays: order.estimatedDispatchDays,
      paymentMethod: order.paymentMethod,
      paymentDeadlineAt: order.paymentDeadlineAt,
      bankTransfer: await getBankTransferDetails(),
      orderUrl: token ? absoluteUrl(orderPagePath(token)) : null,
    },
  };
}
