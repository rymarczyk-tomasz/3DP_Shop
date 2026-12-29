import { withdrawalContent } from "@/content/pl/withdrawal";
import { db } from "@/lib/db";
import type { OrderEmailData, ShipmentEmailData } from "@/lib/email/order-emails";
import { readOrderAccessToken } from "@/lib/orders/access-token";
import { orderPagePath, orderWithdrawalPath } from "@/lib/orders/order-path";
import { readOrderDiscounts } from "@/lib/orders/order-discounts";
import { getBankTransferDetails } from "@/lib/payments/bank-transfer-store";
import { absoluteUrl } from "@/lib/seo/site";
import { formatAddress } from "@/lib/shipping/address";
import type { PostalAddress } from "@/lib/shipping/types";

export type OrderEmailContext = {
  order: OrderEmailData;
  email: string;
  isPaid: boolean;
  // For the documents of the contract (src/lib/legal/order-documents.ts).
  contract: { id: string; termsVersion: string | null; createdAt: Date };
  shipment: ShipmentEmailData | null;
};

type StoredAddress = Partial<PostalAddress>;
type StoredPickupPoint = { name?: string; address?: StoredAddress };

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
    isPaid: order.paidAt !== null,
    contract: { id: order.id, termsVersion: order.termsVersion, createdAt: order.createdAt },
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
      discounts: readOrderDiscounts(order),
      shippingName: order.shippingName,
      shippingGross: order.shippingGross,
      deliveryTo,
      totalGross: order.totalGross,
      estimatedDispatchDays: order.estimatedDispatchDays,
      paymentMethod: order.paymentMethod,
      paymentDeadlineAt: order.paymentDeadlineAt,
      bankTransfer: await getBankTransferDetails(),
      orderUrl: token ? absoluteUrl(orderPagePath(token)) : null,
      withdrawalUrl: absoluteUrl(token ? orderWithdrawalPath(token) : withdrawalContent.path),
    },
  };
}
