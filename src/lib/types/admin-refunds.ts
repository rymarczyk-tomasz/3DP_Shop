import type { PaymentStatus } from "@/generated/prisma/enums";
import type { RefundableItem } from "@/lib/types/refund";

// What the refund section of the panel shows: on the order and on a return request.

export type AdminRefund = {
  id: string;
  amountGross: number;
  shippingGross: number;
  lines: { orderItemId: string; name: string; quantity: number }[];
  overpayment: boolean;
  status: PaymentStatus;
  createdAt: Date;
  settledAt: Date | null;
  transferReference: string | null;
  returnNumber: number | null;
  // PENDING only. "queued": the operator has not taken it yet, so the call will be repeated.
  // "held": the same, but only the admin may repeat it.
  waiting: "queued" | "held" | "operator" | null;
  // Set while an earlier refund, recorded as failed, turned out to have gone out. Sent back with a
  // retry, so the admin confirms the hold he has seen.
  heldAt: Date | null;
  // Held after it may have reached the operator: the customer may get the money twice.
  conflict: boolean;
  // Whether the admin may already record that no money went out.
  canFail: boolean;
};

export type AdminOverpayment = { paymentId: string; amountGross: number; byTransfer: boolean };

export type AdminRefunds = {
  refunds: AdminRefund[];
  // null when nothing of the order itself can be refunded any more.
  form: {
    byTransfer: boolean;
    items: (RefundableItem & { name: string })[];
    shipping: { gross: number; refundedGross: number };
  } | null;
  overpayments: AdminOverpayment[];
  // RefundState.refundCount, sent back with every new refund.
  refundCount: number;
  // false once the customer's data was removed: a transfer title may hold a name.
  keepsReference: boolean;
  // The first and the last day a bank transfer may have, "YYYY-MM-DD" in Poland.
  transferDays: { min: string; max: string };
};
