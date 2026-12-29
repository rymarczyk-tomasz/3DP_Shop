import type { Prisma } from "@/generated/prisma/client";
import { InvoiceKind, PaymentStatus } from "@/generated/prisma/enums";
import { getInvoiceProvider } from "@/lib/invoices/registry";

// The rows are written in the transaction of the payment or the refund itself, so the retry job
// issues the document even when the process stops right after the commit. The unique keys allow one
// invoice per order and one correction per refund. The caller holds the lock on the order row.

const invoiceKey = (orderId: string) => `${InvoiceKind.INVOICE}:${orderId}`;
const correctionKey = (refundId: string) => `${InvoiceKind.CORRECTION}:${refundId}`;

export async function queueInvoice(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  await tx.invoice.createMany({
    data: [{ orderId, kind: InvoiceKind.INVOICE, dedupeKey: invoiceKey(orderId) }],
    skipDuplicates: true,
  });
}

// After a payment. Without a provider nothing is queued: orders from before the integration was
// switched on may already have an invoice made by hand, so the admin decides about each of them.
export async function queueInvoiceOfPaidOrder(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<void> {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { wantsInvoice: true },
  });
  // TODO(owner): a receipt or a personal invoice for the other orders (docs/LEGAL-TODO.md, point
  // 10). It would be queued here, with its own InvoiceKind and document builder.
  if (!order.wantsInvoice || !getInvoiceProvider()) return;
  await queueInvoice(tx, orderId);
}

// Every finished refund of the order that has no correction yet. An order without an invoice needs
// none, and neither does a second payment sent back: it never was on the invoice.
export async function queueCorrections(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<void> {
  const invoice = await tx.invoice.findUnique({
    where: { dedupeKey: invoiceKey(orderId) },
    select: { id: true },
  });
  if (!invoice) return;
  const refunds = await tx.refund.findMany({
    where: {
      orderId,
      status: PaymentStatus.SUCCEEDED,
      overpayment: false,
      invoices: { none: {} },
    },
    orderBy: [{ settledAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    select: { id: true },
  });
  // One by one: Invoice.sequence has to follow the refunds.
  for (const { id } of refunds) {
    await tx.invoice.createMany({
      data: [{ orderId, kind: InvoiceKind.CORRECTION, refundId: id, dedupeKey: correctionKey(id) }],
      skipDuplicates: true,
    });
  }
}
