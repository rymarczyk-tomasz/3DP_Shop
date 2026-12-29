import type {
  NotificationKind,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ReturnStatus,
  ReturnType,
  ShipmentStatus,
} from "@/generated/prisma/enums";
import type { OrderDiscount } from "@/lib/orders/order-discounts";
import type { ParcelProblem } from "@/lib/shipping/parcel-problem";
import type { AdminInvoices } from "@/lib/types/admin-invoices";
import type { OrderCorrectionField } from "@/lib/types/order-correction";
import type { AdminRefunds } from "@/lib/types/admin-refunds";

export type AdminOrderRow = {
  number: number;
  // Shortened ("Marek W."); empty after the customer's data was removed.
  customerName: string;
  createdAt: Date;
  totalGross: number;
  status: OrderStatus;
  // The parcel is coming back or stands still.
  parcelProblem: ParcelProblem | null;
};

export type AdminOrderList = {
  orders: AdminOrderRow[];
  page: number;
  totalPages: number;
  counts: Record<OrderStatus, number>;
  total: number;
};

export type AdminOrderSearchResult = { rows: AdminOrderRow[]; hasMore: boolean };

export type AdminOrderDetails = {
  id: string;
  number: number;
  status: OrderStatus;
  createdAt: Date;
  paidAt: Date | null;
  paymentDeadlineAt: Date | null;
  customer: {
    name: string;
    email: string;
    phone: string;
    hasAccount: boolean;
    // False for an order of an admin, who is not among the customers.
    hasPage: boolean;
  } | null;
  shippingName: string;
  // The pickup point or the courier address, in one line.
  deliveryLine: string | null;
  estimatedDispatchDays: number;
  shipment: {
    status: ShipmentStatus;
    trackingNumber: string | null;
    trackingUrl: string | null;
    problem: ParcelProblem | null;
  } | null;
  paymentMethod: PaymentMethod;
  payments: { id: string; status: PaymentStatus; amountGross: number; createdAt: Date }[];
  // Who the invoice is for.
  buyer: { companyName: string; nip: string; address: string | null } | null;
  items: { id: string; name: string; sku: string; quantity: number; lineTotalGross: number }[];
  itemsGross: number;
  discounts: OrderDiscount[];
  shippingGross: number;
  totalGross: number;
  internalNote: string;
  // Oldest first.
  failedEmails: { id: string; kind: NotificationKind; lastAttemptAt: Date }[];
  actions: AdminOrderActions;
  refunds: AdminRefunds;
  invoices: AdminInvoices;
  returns: { number: number; type: ReturnType; status: ReturnStatus }[];
  // Newest first.
  events: {
    id: string;
    type: string;
    actor: OrderEventActor;
    createdAt: Date;
    // What a correction changed.
    fields: OrderCorrectionField[];
  }[];
};

export type AdminOrderActions = {
  startProgress: boolean;
  // Through the broker or with a number entered by hand.
  ship: boolean;
  // Shipping waits for the result of a refund of some pieces.
  shipWaitsForRefund: boolean;
  deliver: boolean;
  cancel: boolean;
  // The full amount of the bank transfer; null when there is nothing to confirm.
  confirmTransferGross: number | null;
  downloadLabel: boolean;
  writeToCustomer: boolean;
  // The page with the customer's data, open until the parcel is ordered.
  correct: boolean;
  packingSlip: boolean;
  // Development only.
  switchMockShipment: boolean;
};

// Refusals of the order actions, each with its own message in src/content/pl/admin-orders.ts.
export const orderActionRefusals = [
  "not_found",
  "status_changed",
  "already_paid",
  "paid_meanwhile",
  "payment_problem",
  "payment_check_failed",
  "already_shipped",
  "shipping_in_progress",
  "refund_pending",
  "missing_address",
  "missing_pickup_point",
  "provider_error",
  "customer_removed",
  "email_failed",
  "email_not_failed",
  "refund_changed",
  "refund_invalid",
  "refund_exceeds_payment",
  "refund_not_covering",
  "refund_on_hold",
  "refund_held",
  "refund_unanswered",
  "refund_while_shipping",
  "refund_unavailable",
  "refund_rejected",
  "refund_settled",
  "refund_in_progress",
  "transfer_date_invalid",
  "invoice_exists",
  "invoice_in_progress",
  "invoice_unavailable",
  "invoice_refused",
  "invoice_too_soon",
  "invoice_no_answer",
  "return_not_found",
  "return_changed",
  "order_changed",
  "pickup_point_not_found",
  "pickup_points_unavailable",
] as const;

export type OrderActionRefusal = (typeof orderActionRefusals)[number];

export type LabelRefusal = "label_missing" | "label_failed";

export type OrderEventActor = {
  kind: "admin" | "customer" | "guest" | "webhook" | "cron" | "system";
  // The admin's name, so two admins can be told apart.
  name?: string;
};
