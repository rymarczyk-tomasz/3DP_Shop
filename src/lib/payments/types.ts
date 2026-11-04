import type { PaymentMethod } from "@/generated/prisma/enums";

// Contract every payment operator module implements (docs/ARCHITECTURE.md, section 4). Amounts
// are grosze in PLN. A module never touches the database.

export type OnlinePaymentMethod = Extract<PaymentMethod, "ONLINE" | "BLIK">;

export type RegisterPaymentInput = {
  orderId: string;
  orderNumber: number;
  amountGross: number;
  currency: "PLN";
  method: OnlinePaymentMethod;
  // Kept in memory only: never stored or logged.
  blikCode?: string;
  customer: { email: string; name: string };
  description: string;
  returnUrl: string;
  notifyUrl: string;
};

export type RegisterPaymentResult =
  | { kind: "redirect"; externalId: string; redirectUrl: string }
  // BLIK level 0: the customer confirms in the bank app and the webhook follows.
  | { kind: "pending"; externalId: string }
  | { kind: "failed"; reason: "declined" | "invalid_blik" | "provider_error" };

export type WebhookRequest = { headers: Headers; rawBody: string };

export type PaymentWebhookResult =
  | {
      kind: "payment";
      eventId: string;
      externalId: string;
      status: "succeeded" | "failed";
      amountGross: number;
      currency: string;
    }
  | { kind: "refund"; eventId: string; externalRefundId: string; status: "succeeded" | "failed" }
  | { kind: "ignored" }
  // Bad signature: the route answers 400 and changes nothing.
  | { kind: "invalid" };

// What the operator says about a payment when asked directly, for a notification that never
// arrived. "paid" means the operator has also confirmed the transaction (verify), so the money
// is the shop's; eventId matches the one of the notification, which keeps both paths idempotent.
export type PaymentStatusCheck =
  { kind: "paid"; eventId: string; amountGross: number; currency: string } | { kind: "not_paid" };

export type RefundInput = {
  paymentExternalId: string;
  // Our Refund.id, sent as the idempotency key.
  refundId: string;
  amountGross: number;
  reason?: string;
};

export type RefundResult = {
  externalRefundId: string;
  status: "pending" | "succeeded" | "failed";
};

export interface PaymentProvider {
  readonly id: string;
  // Bank transfers are handled by the shop, never by an operator.
  readonly supportedMethods: readonly PaymentMethod[];
  registerPayment(input: RegisterPaymentInput): Promise<RegisterPaymentResult>;
  verifyWebhook(request: WebhookRequest): Promise<PaymentWebhookResult>;
  // Optional: operators that can be asked about a payment (reconcile-payments, the order page).
  getPaymentStatus?(externalId: string): Promise<PaymentStatusCheck>;
  refund(input: RefundInput): Promise<RefundResult>;
}
