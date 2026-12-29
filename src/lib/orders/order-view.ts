import { OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { readStoredBuyer } from "@/lib/invoices/buyer";
import { customerInvoices, type CustomerInvoice } from "@/lib/invoices/customer-invoices";
import { readOrderDiscounts, type OrderDiscount } from "@/lib/orders/order-discounts";
import { orderProgress, type OrderProgress } from "@/lib/orders/order-progress";
import { parcelTracking, type ParcelTracking } from "@/lib/orders/parcel-tracking";
import { unpaidStatuses } from "@/lib/orders/status";
import { formatAddress } from "@/lib/shipping/address";
import type { PostalAddress } from "@/lib/shipping/types";

// The state of the payment as the order page shows it.
export type PaymentState =
  | "paid"
  | "cancelled"
  | "bank_transfer"
  // BLIK sent to the bank, waiting for the customer to confirm.
  | "blik_pending"
  // Back from the operator, but the notification has not arrived yet.
  | "checking"
  // Nothing started, the last attempt failed, or the customer may simply pay again.
  | "retry";

export type OrderView = {
  id: string;
  number: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentState: PaymentState;
  paymentDeadlineAt: Date | null;
  // How long ago the last payment attempt started, for the "still checking" hint.
  lastAttemptAt: Date | null;
  items: { name: string; quantity: number; lineGross: number }[];
  itemsGross: number;
  discounts: OrderDiscount[];
  shippingName: string;
  shippingGross: number;
  pickupPoint: { name: string; address: string } | null;
  shippingAddress: string | null;
  invoice: { companyName: string; nip: string } | null;
  documents: CustomerInvoice[];
  totalGross: number;
  estimatedDispatchDays: number;
  progress: OrderProgress;
  tracking: ParcelTracking | null;
  // The customer has just ordered: thanks and what to do with the e-mail.
  justPlaced: boolean;
  canCancel: boolean;
};

const justPlacedMs = 60 * 60 * 1000;
const justPlacedStatuses: OrderStatus[] = [...unpaidStatuses, OrderStatus.PAID];

type StoredPickupPoint = { name?: string; address?: Partial<PostalAddress> };

const paidStatuses: OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.IN_PROGRESS,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
  OrderStatus.REFUNDED,
];

function paymentStateOf(
  status: OrderStatus,
  method: PaymentMethod,
  lastPayment: { status: PaymentStatus } | undefined,
): PaymentState {
  if (paidStatuses.includes(status)) return "paid";
  if (status === OrderStatus.CANCELLED) return "cancelled";
  if (method === PaymentMethod.BANK_TRANSFER) return "bank_transfer";
  if (lastPayment?.status === PaymentStatus.PENDING) {
    return method === PaymentMethod.BLIK ? "blik_pending" : "checking";
  }
  return "retry";
}

// Only what the order page shows. The caller has already checked the access token.
export async function getOrderView(orderId: string, now = new Date()): Promise<OrderView> {
  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      items: { orderBy: { id: "asc" } },
      invoices: customerInvoices,
      events: { select: { type: true, createdAt: true } },
      shipment: { select: { trackingNumber: true, trackingUrl: true } },
      payments: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true, createdAt: true },
      },
    },
  });
  const lastPayment = order.payments[0];
  const pickupPoint = order.pickupPoint as StoredPickupPoint | null;
  const pickupAddress = formatAddress(pickupPoint?.address);
  const buyer = readStoredBuyer(order);

  return {
    id: order.id,
    number: order.number,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentState: paymentStateOf(order.status, order.paymentMethod, lastPayment),
    paymentDeadlineAt: order.paymentDeadlineAt,
    lastAttemptAt: lastPayment?.createdAt ?? null,
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      lineGross: item.unitGross * item.quantity,
    })),
    itemsGross: order.itemsGross,
    discounts: readOrderDiscounts(order),
    shippingName: order.shippingName,
    shippingGross: order.shippingGross,
    pickupPoint:
      pickupPoint?.name && pickupAddress
        ? { name: pickupPoint.name, address: pickupAddress }
        : null,
    shippingAddress: formatAddress(order.shippingAddress as Partial<PostalAddress> | null),
    invoice: buyer && { companyName: buyer.companyName, nip: buyer.nip },
    documents: order.invoices,
    totalGross: order.totalGross,
    estimatedDispatchDays: order.estimatedDispatchDays,
    progress: orderProgress(order),
    tracking: parcelTracking(order.shipment),
    justPlaced:
      justPlacedStatuses.includes(order.status) &&
      now.getTime() - order.createdAt.getTime() < justPlacedMs,
    canCancel: unpaidStatuses.includes(order.status),
  };
}
