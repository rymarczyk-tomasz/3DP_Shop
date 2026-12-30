import { Prisma } from "@/generated/prisma/client";
import { eraseReviews } from "@/lib/reviews/erase";

// Removes the personal data of one finished order, keeping what accounting needs for 5 years
// (docs/SECURITY.md, section 1): items, amounts, dates, statuses and, for an invoice order, the
// invoice data, which is part of the accounting document. Used when an account is deleted; the
// admin panel reuses it for RODO requests (stage 12).
//
// Order.emailHmac stays on purpose: it keeps per-customer discount limits working and lets a
// consent be attributed (docs/LEGAL-TODO.md, point 12).

// A reserved top-level domain (RFC 2606): no mail can ever be delivered there. Unique per order.
export function anonymizedOrderEmail(orderId: string): string {
  return `deleted-${orderId}@anonymized.invalid`;
}

export function isAnonymizedEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(".invalid");
}

export async function anonymizeOrder(
  tx: Prisma.TransactionClient,
  order: { id: string; wantsInvoice: boolean; userId: string | null },
  now: Date,
): Promise<void> {
  await tx.order.update({
    where: { id: order.id },
    data: {
      userId: null,
      email: anonymizedOrderEmail(order.id),
      customerName: "",
      phone: "",
      shippingAddress: Prisma.DbNull,
      // Free text of the admin, which may name the customer.
      internalNote: null,
      // The order link stops working; the unique token hash stays as an unusable value.
      accessTokenEncrypted: null,
      accessTokenExpiresAt: now,
      ...(order.wantsInvoice ? {} : { invoiceData: Prisma.DbNull }),
      reviewEmailAgreedAt: null,
      anonymizedAt: now,
    },
  });
  // Closed return requests keep their items, dates and status for the settlement.
  await tx.returnRequest.updateMany({
    where: { orderId: order.id },
    data: { reason: null, adminNote: null, decisionMessage: null },
  });
  // A transfer title may name the customer.
  await tx.refund.updateMany({
    where: { orderId: order.id },
    data: { reason: null, transferReference: null },
  });
  await eraseReviews(tx, { id: order.id });
  if (order.userId) {
    await tx.orderEvent.updateMany({
      where: { orderId: order.id, actor: `customer:${order.userId}` },
      data: { actor: "customer" },
    });
  }
}
