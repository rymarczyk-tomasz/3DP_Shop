import type { Prisma } from "@/generated/prisma/client";
import { NotificationKind } from "@/generated/prisma/enums";
import { invoiceNotificationKey } from "@/lib/notifications/keys";
import type { NotificationTarget } from "@/lib/notifications/orders";
import type { InvoiceProblem } from "@/lib/invoices/types";

type InvoiceRow = { id: string; orderId: string };

async function queue(
  tx: Prisma.TransactionClient,
  { id, orderId }: InvoiceRow,
  kind: NotificationKind,
  problem?: InvoiceProblem,
): Promise<NotificationTarget> {
  const target = {
    dedupeKey: invoiceNotificationKey(kind, id, problem),
    orderId,
    kind,
    returnRequestId: null,
  };
  await tx.notification.createMany({ data: [target], skipDuplicates: true });
  return target;
}

// Nothing goes to a customer whose data was removed.
export async function queueInvoiceEmail(
  tx: Prisma.TransactionClient,
  invoice: InvoiceRow,
): Promise<NotificationTarget[]> {
  const { anonymizedAt } = await tx.order.findUniqueOrThrow({
    where: { id: invoice.orderId },
    select: { anonymizedAt: true },
  });
  return anonymizedAt ? [] : [await queue(tx, invoice, NotificationKind.INVOICE_READY)];
}

// The owner hears about each problem of one document once.
export const queueInvoiceProblem = (
  tx: Prisma.TransactionClient,
  invoice: InvoiceRow,
  problem: InvoiceProblem,
): Promise<NotificationTarget> =>
  queue(tx, invoice, NotificationKind.ADMIN_INVOICE_PROBLEM, problem);
