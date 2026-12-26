import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShipmentStatus,
} from "@/generated/prisma/enums";

export type AdminOrderRow = {
  number: number;
  // Shortened ("Marek W."); empty after the customer's data was removed.
  customerName: string;
  createdAt: Date;
  totalGross: number;
  status: OrderStatus;
};

export type AdminOrderList = {
  orders: AdminOrderRow[];
  page: number;
  totalPages: number;
  counts: Record<OrderStatus, number>;
  total: number;
};

export type AdminOrderSearchResult = { orders: AdminOrderRow[]; hasMore: boolean };

export type AdminOrderDetails = {
  id: string;
  number: number;
  status: OrderStatus;
  createdAt: Date;
  paidAt: Date | null;
  paymentDeadlineAt: Date | null;
  customer: { name: string; email: string; phone: string; hasAccount: boolean } | null;
  shippingName: string;
  // The pickup point or the courier address, in one line.
  deliveryLine: string | null;
  estimatedDispatchDays: number;
  shipment: {
    status: ShipmentStatus;
    trackingNumber: string | null;
    trackingUrl: string | null;
  } | null;
  paymentMethod: PaymentMethod;
  payments: { id: string; status: PaymentStatus; amountGross: number; createdAt: Date }[];
  invoice: { companyName: string; nip: string; address: string | null } | null;
  items: { id: string; name: string; sku: string; quantity: number; lineTotalGross: number }[];
  itemsGross: number;
  discountGross: number;
  discountCode: string | null;
  shippingGross: number;
  totalGross: number;
  internalNote: string;
  // Newest first.
  events: { id: string; type: string; actor: OrderEventActor; createdAt: Date }[];
};

export type OrderEventActor = {
  kind: "admin" | "customer" | "guest" | "webhook" | "cron" | "system";
  // The admin's name, so two admins can be told apart.
  name?: string;
};
