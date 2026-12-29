import type { DiscountRejection } from "@/lib/types/cart";

export type CheckoutErrorCode =
  | "invalid_input"
  | "empty_cart"
  | "sales_paused"
  | "total_changed"
  | "terms_changed"
  | "quantity_limit"
  | "shipping_unavailable"
  | "pickup_point_not_found"
  | "pickup_points_unavailable"
  | "payment_unavailable"
  | "discount_rejected"
  | "rate_limited"
  | "server_error";

// Checked at checkout only, because they need the customer's e-mail.
export type CheckoutDiscountRejection = "first_order_only" | "customer_limit";

export type PaymentStartFailure = "invalid_blik" | "declined" | "provider_error";

export type CheckoutError = {
  ok: false;
  error: CheckoutErrorCode;
  discountReason?: DiscountRejection | CheckoutDiscountRejection;
};

// What the checkout does next. The token is the guest's only key to the order page.
export type PaymentNext =
  | { kind: "redirect"; url: string }
  | { kind: "blik_pending" }
  | { kind: "bank_transfer" }
  | { kind: "failed"; reason: PaymentStartFailure };

export type PlaceOrderResult =
  { ok: true; orderNumber: number; accessToken: string; payment: PaymentNext } | CheckoutError;
