import { PaymentMethod } from "@/generated/prisma/enums";
import type { AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import { transferStatuses } from "@/lib/orders/status";
import { manualPaymentProviderId } from "@/lib/payments/registry";

export type ConfirmTransferResult =
  "paid" | "late_payment_restored" | "already_paid" | "not_found" | "not_allowed";

// "Potwierdź przelew": the admin saw the full amount on the bank account. The amount comes from
// the payment row, never from the browser, and the change goes through markOrderPaid().
export async function confirmBankTransfer(
  orderId: string,
  { actorLabel, audit }: { actorLabel: string; audit: AuditActor },
): Promise<ConfirmTransferResult> {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      status: true,
      paidAt: true,
      paymentMethod: true,
      payments: {
        where: { provider: manualPaymentProviderId },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, amountGross: true },
      },
    },
  });
  if (!order) return "not_found";
  const [payment] = order.payments;
  if (order.paymentMethod !== PaymentMethod.BANK_TRANSFER || !payment) return "not_allowed";
  if (!transferStatuses.includes(order.status)) {
    return order.paidAt ? "already_paid" : "not_allowed";
  }

  const result = await markOrderPaid({
    payment: { paymentId: payment.id },
    amountGross: payment.amountGross,
    currency: "PLN",
    actorLabel,
    audit: { actor: audit, action: "order.transfer_confirm" },
  });
  switch (result) {
    case "paid":
    case "late_payment_restored":
    case "already_paid":
      return result;
    default:
      return "not_allowed";
  }
}
