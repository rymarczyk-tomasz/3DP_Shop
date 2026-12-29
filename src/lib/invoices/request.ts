import type { Prisma } from "@/generated/prisma/client";
import { InvoiceKind, InvoiceStatus, OrderStatus } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { storedBuyerOf } from "@/lib/invoices/buyer";
import { issueOrderInvoices } from "@/lib/invoices/issue";
import { queueCorrections, queueInvoice } from "@/lib/invoices/queue";
import { refreshInvoice } from "@/lib/invoices/refresh";
import { getInvoiceProvider } from "@/lib/invoices/registry";
import { isFinal } from "@/lib/invoices/state";
import { lockOrder } from "@/lib/orders/lock-order";
import type { InvoiceOutcome } from "@/lib/types/admin-invoices";
import type { CompanyDetails } from "@/lib/validation/checkout";

// What the admin can do with the invoices of one order. The document itself is always issued by
// issueOrderInvoices(), the same way as after a payment.

export type InvoiceRefusal =
  | "not_found"
  | "status_changed"
  | "customer_removed"
  | "invoice_exists"
  | "invoice_in_progress"
  | "invoice_unavailable"
  | "invoice_refused"
  | "invoice_too_soon"
  | "invoice_no_answer";

export class InvoiceActionError extends Error {
  constructor(readonly reason: InvoiceRefusal) {
    super(`Invoice action refused: ${reason}`);
    this.name = "InvoiceActionError";
  }
}

type Change = { actorLabel: string; audit: AuditActor };

// Paid, with the parcel or the money not (wholly) gone back.
const invoiceableStatuses: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.IN_PROGRESS,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

type RequestableOrder = {
  status: OrderStatus;
  anonymizedAt: Date | null;
  invoices: {
    kind: InvoiceKind;
    status: InvoiceStatus;
    requestedAt: Date | null;
  }[];
};

// Why no invoice can be ordered now, or null. The buyer's data may change only while the provider
// has certainly not seen it.
export function invoiceRequestBlock(order: RequestableOrder): InvoiceRefusal | null {
  if (!invoiceableStatuses.includes(order.status)) return "status_changed";
  if (order.anonymizedAt) return "customer_removed";
  if (!getInvoiceProvider()) return "invoice_unavailable";
  return seenByProvider(order.invoices);
}

function seenByProvider(invoices: RequestableOrder["invoices"]): InvoiceRefusal | null {
  const existing = invoices.find(({ kind }) => kind === InvoiceKind.INVOICE);
  if (!existing || existing.status === InvoiceStatus.FAILED) return null;
  if (existing.status !== InvoiceStatus.PENDING) return "invoice_exists";
  return existing.requestedAt ? "invoice_in_progress" : null;
}

export const buyerInvoicesSelect = {
  kind: true,
  status: true,
  requestedAt: true,
  lastAttemptAt: true,
} satisfies Prisma.InvoiceSelect;

type BuyerInvoice = Prisma.InvoiceGetPayload<{ select: typeof buyerInvoicesSelect }>;

const isReserved = (invoices: readonly BuyerInvoice[]) =>
  invoices.some(
    ({ kind, status, lastAttemptAt }) =>
      kind === InvoiceKind.INVOICE &&
      status === InvoiceStatus.PENDING &&
      lastAttemptAt !== null &&
      Date.now() - lastAttemptAt.getTime() < reservedForMs,
  );

// Why the company on the order cannot be corrected any more, or null.
export const buyerChangeBlock = (invoices: BuyerInvoice[]): InvoiceRefusal | null =>
  seenByProvider(invoices) ?? (isReserved(invoices) ? "invoice_in_progress" : null);

const startAgain = () =>
  ({
    status: InvoiceStatus.PENDING,
    problem: null,
    attempts: 0,
    lastAttemptAt: new Date(),
  }) satisfies Prisma.InvoiceUpdateManyMutationInput;

// Between saving the buyer and asking the provider. Another admin's buyer must not slip in there.
const reservedForMs = 30 * 1000;

// "Wystaw fakturę": the invoice for an order that has none, or whose data was refused. Refunds
// already paid out get their corrections right after it.
export async function requestInvoice(
  { orderId, buyer }: { orderId: string; buyer: CompanyDetails },
  { actorLabel, audit }: Change,
): Promise<InvoiceOutcome> {
  await db.$transaction(async (tx) => {
    if (!(await lockOrder(tx, orderId))) throw new InvoiceActionError("not_found");
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: {
        status: true,
        anonymizedAt: true,
        invoices: { select: buyerInvoicesSelect },
      },
    });
    const block = invoiceRequestBlock(order);
    if (block) throw new InvoiceActionError(block);
    if (isReserved(order.invoices)) throw new InvoiceActionError("invoice_in_progress");

    await tx.order.update({
      where: { id: orderId },
      data: {
        wantsInvoice: true,
        invoiceData: storedBuyerOf(buyer),
      },
    });
    await queueInvoice(tx, orderId);
    await tx.invoice.updateMany({
      where: { orderId, kind: InvoiceKind.INVOICE },
      data: startAgain(),
    });
    await queueCorrections(tx, orderId);
    await tx.orderEvent.create({
      data: { orderId, type: "INVOICE_REQUESTED", actor: actorLabel },
    });
    // The buyer stays out of the audit: it is in the order.
    await recordAudit(tx, audit, {
      action: "order.invoice_request",
      entityType: "Order",
      entityId: orderId,
    });
  });
  await issueOrderInvoices(orderId);
  const invoice = await db.invoice.findFirstOrThrow({
    where: { orderId, kind: InvoiceKind.INVOICE },
    select: { id: true },
  });
  return outcomeOf(invoice.id);
}

// "Spróbuj teraz": the call of the retry job without the wait. A refused correction is tried again
// after the owner has put its cause right.
export async function retryInvoiceNow(
  { orderId, invoiceId }: { orderId: string; invoiceId: string },
  { audit }: Pick<Change, "audit">,
): Promise<InvoiceOutcome> {
  await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const invoice = await tx.invoice.findFirst({
      where: { id: invoiceId, orderId },
      select: { kind: true, status: true },
    });
    if (!invoice) throw new InvoiceActionError("not_found");
    if (invoice.status === InvoiceStatus.FAILED && invoice.kind === InvoiceKind.CORRECTION) {
      await tx.invoice.update({ where: { id: invoiceId }, data: startAgain() });
    } else if (invoice.status !== InvoiceStatus.PENDING) {
      throw new InvoiceActionError("status_changed");
    }
    await recordAudit(tx, audit, {
      action: "order.invoice_retry",
      entityType: "Invoice",
      entityId: invoiceId,
    });
  });
  await issueOrderInvoices(orderId);
  return outcomeOf(invoiceId);
}

// "Sprawdź stan": reads the document from the provider, and issues what waited for it.
export async function refreshInvoiceNow(
  { orderId, invoiceId }: { orderId: string; invoiceId: string },
  { audit }: Pick<Change, "audit">,
): Promise<InvoiceOutcome> {
  const invoice = await db.invoice.count({ where: { id: invoiceId, orderId } });
  if (invoice === 0) throw new InvoiceActionError("not_found");
  // It may send the document to KSeF and issue the corrections behind it.
  await recordAudit(db, audit, {
    action: "order.invoice_check",
    entityType: "Invoice",
    entityId: invoiceId,
  });
  switch (await refreshInvoice(invoiceId)) {
    case "too_soon":
      throw new InvoiceActionError("invoice_too_soon");
    case "no_answer":
      throw new InvoiceActionError("invoice_no_answer");
    case "not_configured":
      throw new InvoiceActionError("invoice_unavailable");
    case "skipped":
      throw new InvoiceActionError("status_changed");
    case "final":
      await issueOrderInvoices(orderId);
      return "ready";
    case "waiting":
      return "ksef";
    case "problem":
      return "problem";
  }
}

async function outcomeOf(invoiceId: string): Promise<InvoiceOutcome> {
  const invoice = await db.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    select: { status: true, problem: true, ksefStatus: true },
  });
  switch (invoice.status) {
    case InvoiceStatus.PENDING:
      if (!getInvoiceProvider()) throw new InvoiceActionError("invoice_unavailable");
      return "waiting";
    case InvoiceStatus.FAILED:
      throw new InvoiceActionError("invoice_refused");
    case InvoiceStatus.CANCELLED:
      throw new InvoiceActionError("status_changed");
    case InvoiceStatus.ISSUED:
      if (isFinal(invoice)) return "ready";
      return invoice.ksefStatus === "PROCESSING" && !invoice.problem ? "ksef" : "problem";
  }
}
