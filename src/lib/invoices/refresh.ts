import { InvoiceStatus, KsefStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { queueInvoiceEmail, queueInvoiceProblem } from "@/lib/invoices/notify";
import { getInvoiceProviderById } from "@/lib/invoices/registry";
import { isFinal } from "@/lib/invoices/state";
import { asInvoiceProblem, type InvoiceProblem, type IssuedInvoice } from "@/lib/invoices/types";
import { deliverAll, type NotificationTarget } from "@/lib/notifications/orders";
import { lockOrder } from "@/lib/orders/lock-order";

// Reads an issued document again: whether KSeF took it, and whether the owner has put a wrong total
// right in the provider's panel. Nothing here changes or deletes the document itself; one that is
// in KSeF can only be corrected.

// One check at a time, and no two requests to send the same document.
const checkEveryMs = 60 * 1000;
// "server_error": the provider does not repeat the call; its guide allows three more.
const maxKsefSends = 4;
// KSeF usually answers within seconds, so a day means that something is wrong.
const ksefPatienceMs = 24 * 60 * 60 * 1000;

export type RefreshInvoiceResult =
  "final" | "waiting" | "problem" | "no_answer" | "too_soon" | "not_configured" | "skipped";

export async function refreshInvoice(
  invoiceId: string,
  now = new Date(),
): Promise<RefreshInvoiceResult> {
  const invoice = await db.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice?.externalId || invoice.status !== InvoiceStatus.ISSUED) return "skipped";
  const provider = getInvoiceProviderById(invoice.provider);
  if (!provider) return "not_configured";
  const { count } = await db.invoice.updateMany({
    where: {
      id: invoiceId,
      OR: [
        { ksefCheckedAt: null },
        { ksefCheckedAt: { lte: new Date(now.getTime() - checkEveryMs) } },
      ],
    },
    data: { ksefCheckedAt: now },
  });
  if (count === 0) return "too_soon";

  let current: IssuedInvoice;
  let problem: InvoiceProblem | null = asInvoiceProblem(invoice.problem);
  try {
    current = await provider.get(invoice.externalId);
    if (problem === "total_mismatch") {
      const { totalGross } = await db.order.findUniqueOrThrow({
        where: { id: invoice.orderId },
        select: { totalGross: true },
      });
      if (current.totalGross === totalGross) problem = null;
    }
    const waits = invoice.ksefStatus === KsefStatus.PROCESSING;
    const toSend =
      (current.ksefStatus === null && waits) ||
      (current.ksefStatus === "SERVER_ERROR" && invoice.ksefSends < maxKsefSends);
    if (toSend && problem === null) {
      // Counted before the call, so a lost answer counts too.
      await db.invoice.update({
        where: { id: invoiceId },
        data: { ksefSends: { increment: 1 } },
      });
      const sent = await provider.sendToKsef(invoice.externalId);
      current = { ...sent, ksefStatus: sent.ksefStatus ?? KsefStatus.PROCESSING };
    }
  } catch (error) {
    // The class only: an answer that does not match the schema would quote itself.
    console.error(
      `[invoice] ${invoiceId}: state not read`,
      error instanceof Error ? error.name : "unknown",
    );
    return "no_answer";
  }

  const ksefStatus = nextKsefStatus(invoice, current);
  const emails = await db.$transaction(async (tx): Promise<NotificationTarget[]> => {
    await lockOrder(tx, invoice.orderId);
    const before = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    const after = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        problem,
        ksefStatus,
        ksefNumber: current.ksefNumber,
        // The owner may have given it another number before it was sent.
        number: current.number,
      },
    });
    if (after.ksefStatus !== before.ksefStatus && after.ksefStatus !== KsefStatus.PROCESSING) {
      await tx.orderEvent.create({
        data: { orderId: invoice.orderId, type: `INVOICE_KSEF_${ksefStatus}`, actor: "system" },
      });
    }
    if (isFinal(after)) return queueInvoiceEmail(tx, after);
    if (after.ksefStatus === KsefStatus.REJECTED) {
      return [await queueInvoiceProblem(tx, after, "ksef_rejected")];
    }
    const late =
      after.ksefStatus === KsefStatus.PROCESSING &&
      now.getTime() - (after.issuedAt ?? after.createdAt).getTime() > ksefPatienceMs;
    return late ? [await queueInvoiceProblem(tx, after, "ksef_waiting")] : [];
  });
  await deliverAll(emails);
  if (problem !== null || ksefStatus === KsefStatus.REJECTED) return "problem";
  return ksefStatus === KsefStatus.PROCESSING ? "waiting" : "final";
}

function nextKsefStatus(
  { ksefStatus, ksefSends }: { ksefStatus: KsefStatus | null; ksefSends: number },
  current: IssuedInvoice,
): KsefStatus | null {
  if (current.ksefStatus === "SERVER_ERROR") {
    return ksefSends >= maxKsefSends ? KsefStatus.REJECTED : KsefStatus.PROCESSING;
  }
  // Never back to "does not go to KSeF" once it was meant to.
  return current.ksefStatus ?? ksefStatus;
}
