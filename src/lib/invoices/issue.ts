import type { Prisma } from "@/generated/prisma/client";
import { InvoiceKind, InvoiceStatus, KsefStatus, OrderStatus } from "@/generated/prisma/enums";
import { runAfterResponse } from "@/lib/after-response";
import { isAlertSent, reportProblem, reportRecovery } from "@/lib/alerts/store";
import { db } from "@/lib/db";
import { readInvoiceBuyer } from "@/lib/invoices/buyer";
import { buildCorrection, buildVatInvoice, InvoiceAmountsError } from "@/lib/invoices/document";
import { queueInvoiceEmail, queueInvoiceProblem } from "@/lib/invoices/notify";
import { refreshInvoice } from "@/lib/invoices/refresh";
import { getInvoiceProvider, getInvoiceProviderById } from "@/lib/invoices/registry";
import { isFinal } from "@/lib/invoices/state";
import {
  InvoiceRefusedError,
  type InvoiceDocument,
  type InvoiceProblem,
  type InvoiceProvider,
  type IssuedInvoice,
} from "@/lib/invoices/types";
import { deliverAll, type NotificationTarget } from "@/lib/notifications/orders";
import { lockOrder } from "@/lib/orders/lock-order";
import { receivedPaymentStatuses } from "@/lib/orders/refund-state";
import { retryDelayMs } from "@/lib/retry-delay";
import { runningClock } from "@/lib/running-clock";

// One path for every invoice and correction: after a payment, after a refund, from the panel and
// from the retry job. The row in the database is claimed first, the provider is called outside any
// transaction, and the same reference goes with every attempt (docs/FAKTUROWNIA.md).

const minuteMs = 60 * 1000;
// Longer than one attempt may take: up to four calls of 20 seconds.
export const invoiceLeaseMs = 3 * minuteMs;
// After so many calls without an answer the owner gets an e-mail. The job goes on.
export const invoiceAttemptsBeforeAlert = 5;

export type IssueInvoiceResult =
  | "issued"
  // No clear answer: the document waits for another call.
  | "not_sent"
  // Refused, or the data is wrong; waits for the admin.
  | "failed"
  // The whole order went back before anything was issued.
  | "cancelled"
  | "not_configured"
  // Finished, taken by another request, or waiting for an earlier document.
  | "skipped";

const claimSelect = {
  id: true,
  number: true,
  status: true,
  paidAt: true,
  createdAt: true,
  paymentMethod: true,
  wantsInvoice: true,
  invoiceData: true,
  shippingName: true,
  shippingGross: true,
  shippingVatRate: true,
  totalGross: true,
  items: {
    orderBy: { id: "asc" },
    select: { id: true, name: true, quantity: true, vatRate: true, lineTotalGross: true },
  },
  payments: {
    where: { status: { in: [...receivedPaymentStatuses] } },
    // The first payment received is the one the order was paid with.
    orderBy: [{ receivedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }, { id: "asc" }],
    take: 1,
    select: { method: true },
  },
  invoices: {
    orderBy: { sequence: "asc" },
    include: {
      refund: {
        select: { id: true, items: true, shippingGross: true, amountGross: true, settledAt: true },
      },
    },
  },
} satisfies Prisma.OrderSelect;

type ClaimOrder = Prisma.OrderGetPayload<{ select: typeof claimSelect }>;
type ClaimInvoice = ClaimOrder["invoices"][number];

type Claim = {
  orderId: string;
  attempts: number;
  now: Date;
  // The last call that may have created the document without telling us.
  requestedBefore: Date | null;
  provider: InvoiceProvider;
  document: InvoiceDocument;
  // The order has gone back whole since the last attempt: only look for what that one created.
  onlyFind: boolean;
};

// How long the shop looks for a document it may have asked for, before it decides there is none.
const searchForMs = 60 * minuteMs;

class BuyerIncompleteError extends Error {}

function buildDocument(order: ClaimOrder, invoice: ClaimInvoice, now: Date): InvoiceDocument {
  const buyer = readInvoiceBuyer(order);
  if (!buyer) throw new BuyerIncompleteError();
  const soldAt = order.paidAt ?? order.createdAt;
  const common = {
    buyer,
    paymentMethod: order.payments[0]?.method ?? order.paymentMethod,
  };
  if (invoice.kind === InvoiceKind.INVOICE) {
    return buildVatInvoice(order, { ...common, dates: { now, soldAt, paidAt: soldAt } });
  }
  const corrected = originalOf(order)?.externalId;
  if (!invoice.refund || !corrected) throw new InvoiceAmountsError();
  return buildCorrection(order, {
    ...common,
    dates: { now, soldAt, paidAt: invoice.refund.settledAt ?? now },
    refund: invoice.refund,
    earlier: correctionsBefore(order, invoice).flatMap(({ refund }) => (refund ? [refund] : [])),
    correctedExternalId: corrected,
  });
}

const originalOf = ({ invoices }: ClaimOrder) =>
  invoices.find(({ kind }) => kind === InvoiceKind.INVOICE);

const correctionsBefore = ({ invoices }: ClaimOrder, { sequence }: ClaimInvoice) =>
  invoices.filter(
    (other) =>
      other.kind === InvoiceKind.CORRECTION &&
      other.sequence < sequence &&
      other.status !== InvoiceStatus.CANCELLED,
  );

// Who issues it. A correction, and a document that may exist already, stay with their provider.
function providerOf(order: ClaimOrder, invoice: ClaimInvoice): InvoiceProvider | null {
  if (invoice.kind === InvoiceKind.CORRECTION) {
    return getInvoiceProviderById(originalOf(order)?.provider ?? null);
  }
  return invoice.requestedAt ? getInvoiceProviderById(invoice.provider) : getInvoiceProvider();
}

// The invoice was never issued and never will be, because the whole order has gone back.
function nothingToCorrect(order: ClaimOrder): boolean {
  const status = originalOf(order)?.status;
  return (
    status === InvoiceStatus.CANCELLED ||
    (status === InvoiceStatus.FAILED && order.status === OrderStatus.REFUNDED)
  );
}

async function cancelPending(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  await tx.invoice.updateMany({
    where: { orderId, status: { in: [InvoiceStatus.PENDING, InvoiceStatus.FAILED] } },
    data: { status: InvoiceStatus.CANCELLED, leaseUntil: null, problem: null },
  });
  await tx.orderEvent.create({ data: { orderId, type: "INVOICE_NOT_NEEDED", actor: "system" } });
}

type ClaimResult =
  | { claim: Claim }
  | { result: Exclude<IssueInvoiceResult, "issued">; emails: NotificationTarget[] };

// Takes the lease under the lock of the order, so a refund that is being settled, an admin's click
// and the job wait for each other here.
async function claimInvoice(invoiceId: string, now: Date): Promise<ClaimResult> {
  return db.$transaction(async (tx): Promise<ClaimResult> => {
    const stop = (
      result: Exclude<IssueInvoiceResult, "issued">,
      emails: NotificationTarget[] = [],
    ) => ({ result, emails });

    const found = await tx.invoice.findUnique({
      where: { id: invoiceId },
      select: { orderId: true },
    });
    if (!found) return stop("skipped");
    await lockOrder(tx, found.orderId);
    const order = await tx.order.findUniqueOrThrow({
      where: { id: found.orderId },
      select: claimSelect,
    });
    const invoice = order.invoices.find(({ id }) => id === invoiceId);
    if (!invoice || invoice.status !== InvoiceStatus.PENDING) return stop("skipped");
    if (invoice.leaseUntil && invoice.leaseUntil > now) return stop("skipped");

    const isOriginal = invoice.kind === InvoiceKind.INVOICE;
    if (!isOriginal && nothingToCorrect(order)) {
      await cancelPending(tx, order.id);
      return stop("cancelled");
    }
    const earlier = isOriginal ? [] : [originalOf(order), ...correctionsBefore(order, invoice)];
    if (earlier.some((other) => !other || !isFinal(other))) return stop("skipped");

    const wentBack = isOriginal && order.status === OrderStatus.REFUNDED;
    if (wentBack && !invoice.requestedAt) {
      await cancelPending(tx, order.id);
      return stop("cancelled");
    }
    const provider = providerOf(order, invoice);
    if (!provider) return stop("not_configured");

    let document: InvoiceDocument;
    try {
      document = buildDocument(order, invoice, now);
    } catch (error) {
      const problem =
        error instanceof BuyerIncompleteError
          ? "buyer_incomplete"
          : error instanceof InvoiceAmountsError
            ? "amounts"
            : null;
      if (!problem) throw error;
      return stop("failed", await fail(tx, invoice, problem));
    }
    const { attempts } = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        provider: provider.id,
        attempts: { increment: 1 },
        lastAttemptAt: now,
        leaseUntil: new Date(now.getTime() + invoiceLeaseMs),
        // Moves with every call that may create it, so the search is counted from the last one.
        ...(wentBack ? {} : { requestedAt: now }),
      },
      select: { attempts: true },
    });
    return {
      claim: {
        orderId: order.id,
        now,
        attempts,
        requestedBefore: invoice.requestedAt,
        provider,
        document,
        onlyFind: wentBack,
      },
    };
  });
}

async function fail(
  tx: Prisma.TransactionClient,
  invoice: { id: string; orderId: string },
  problem: InvoiceProblem,
): Promise<NotificationTarget[]> {
  await tx.invoice.update({
    where: { id: invoice.id },
    data: { status: InvoiceStatus.FAILED, problem, leaseUntil: null, requestedAt: null },
  });
  await tx.orderEvent.create({
    data: { orderId: invoice.orderId, type: "INVOICE_FAILED", message: problem, actor: "system" },
  });
  return [await queueInvoiceProblem(tx, invoice, problem)];
}

// The search comes first after an attempt without an answer. A refusal may also mean that the
// document exists already (oid_unique), so it is looked for before it counts.
async function callProvider({
  provider,
  document,
  requestedBefore,
  onlyFind,
  now,
}: Claim): Promise<IssuedInvoice | null> {
  const find = () => provider.find(document.reference, document.kind);
  if (requestedBefore) {
    const existing = await find();
    if (existing || onlyFind) return existing;
  }
  try {
    return await provider.issue(document);
  } catch (error) {
    if (!(error instanceof InvoiceRefusedError) || error.reason === "access") throw error;
    const existing = await find();
    if (existing) return existing;
    // An earlier call may still have created it, so the refusal is not the last word yet.
    throw mayTurnUp(requestedBefore, now)
      ? new InvoiceRefusedError("duplicate", error.message)
      : error;
  }
}

const mayTurnUp = (requestedBefore: Date | null, now: Date): boolean =>
  requestedBefore !== null && now.getTime() - requestedBefore.getTime() < searchForMs;

function describeError(error: unknown): string {
  if (error instanceof InvoiceRefusedError) return error.message;
  if (!(error instanceof Error)) return "unknown";
  const { status } = error as Error & { status?: unknown };
  return typeof status === "number" ? `${error.name} ${status}` : error.name;
}

export async function issueInvoice(
  invoiceId: string,
  startedAt = new Date(),
): Promise<IssueInvoiceResult> {
  const clock = runningClock(startedAt);
  const now = startedAt;
  const claimed = await claimInvoice(invoiceId, now);
  if ("result" in claimed) {
    await deliverAll(claimed.emails);
    return claimed.result;
  }
  const { claim } = claimed;
  const { orderId, attempts, provider, document } = claim;
  const invoice = { id: invoiceId, orderId };

  // Runs only while this attempt still decides: the lease may have run out and another begun.
  const settle = (work: (tx: Prisma.TransactionClient) => Promise<NotificationTarget[]>) =>
    db.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const own = await tx.invoice.count({
        where: { id: invoiceId, attempts, status: InvoiceStatus.PENDING },
      });
      return own === 1 ? { emails: await work(tx) } : null;
    });

  let issued: IssuedInvoice | null;
  try {
    issued = await callProvider(claim);
  } catch (error) {
    console.error(`[invoice] ${invoiceId}: not issued`, describeError(error));
    const refused = error instanceof InvoiceRefusedError ? error.reason : null;
    const providerFailed = refused === null || refused === "access";
    if (providerFailed) await reportProblem("invoices");
    // One e-mail about the provider says it all, so a day without it does not send one per order.
    const ownerKnows = providerFailed && (await isAlertSent("invoices"));
    const saved = await settle(async (tx) => {
      if (refused === "data") return fail(tx, invoice, "refused");
      await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          leaseUntil: null,
          // Refused, so this attempt created nothing. A duplicate was created by an earlier one.
          ...(refused === "access" || (refused === "duplicate" && claim.requestedBefore)
            ? { requestedAt: claim.requestedBefore }
            : {}),
        },
      });
      return attempts === invoiceAttemptsBeforeAlert && !ownerKnows
        ? [await queueInvoiceProblem(tx, invoice, "not_sent")]
        : [];
    });
    if (!saved) return "skipped";
    await deliverAll(saved.emails);
    return refused === "data" ? "failed" : "not_sent";
  }

  await reportRecovery("invoices");

  if (!issued) {
    // The document may turn up a moment after the call that was cut off.
    const stillLooking = mayTurnUp(claim.requestedBefore, now);
    await settle(async (tx) => {
      if (stillLooking) {
        await tx.invoice.update({ where: { id: invoiceId }, data: { leaseUntil: null } });
      } else {
        await cancelPending(tx, orderId);
      }
      return [];
    });
    return stillLooking ? "not_sent" : "cancelled";
  }

  const { externalId, number, totalGross, ksefNumber } = issued;
  const mismatch = totalGross !== document.totalGross;
  // Saved as on its way even before the shop asks for it, so the job asks when this process stops.
  const ksefStatus =
    issued.ksefStatus === "SERVER_ERROR" || (issued.ksefStatus === null && provider.usesKsef)
      ? KsefStatus.PROCESSING
      : issued.ksefStatus;
  const row = {
    status: InvoiceStatus.ISSUED,
    problem: mismatch ? ("total_mismatch" as const) : null,
    ksefStatus,
  };
  const saved = await settle(async (tx) => {
    await tx.invoice.update({
      where: { id: invoiceId },
      data: { ...row, externalId, number, ksefNumber, issuedAt: now, leaseUntil: null },
    });
    await tx.orderEvent.create({
      data: {
        orderId,
        type: document.kind === InvoiceKind.INVOICE ? "INVOICE_ISSUED" : "CORRECTION_ISSUED",
        message: number,
        actor: "system",
      },
    });
    if (row.problem) return [await queueInvoiceProblem(tx, invoice, row.problem)];
    return isFinal(row) ? queueInvoiceEmail(tx, invoice) : [];
  });
  if (!saved) return "skipped";
  await deliverAll(saved.emails);
  // Sends it to KSeF, or tells the owner that KSeF has refused it already.
  if (!row.problem && !isFinal(row)) await refreshInvoice(invoiceId, clock());
  return "issued";
}

// Everything the order still waits for, in order. Never throws: the payment or the refund that led
// here is done, and the job repeats what is left.
export async function issueOrderInvoices(
  orderId: string,
  { now = new Date(), onlyDue = false }: { now?: Date; onlyDue?: boolean } = {},
): Promise<IssueInvoiceResult[]> {
  const clock = runningClock(now);
  const results: IssueInvoiceResult[] = [];
  const tried: string[] = [];
  try {
    for (;;) {
      // Read again each time: a refund may have queued a correction meanwhile.
      const next = await db.invoice.findFirst({
        where: { orderId, status: InvoiceStatus.PENDING, id: { notIn: tried } },
        orderBy: { sequence: "asc" },
        select: { id: true, attempts: true, lastAttemptAt: true },
      });
      if (!next || (onlyDue && !isDue(next, now))) return results;
      tried.push(next.id);
      const result = await issueInvoice(next.id, clock());
      results.push(result);
      if (result !== "issued") return results;
    }
  } catch (error) {
    console.error(`[invoice] order ${orderId}: stopped`, describeError(error));
    return [...results, "not_sent"];
  }
}

// The provider may take many seconds, and neither the customer nor the payment operator waits for it.
export const issueInvoicesAfterResponse = (orderId: string): Promise<void> =>
  runAfterResponse(async () => {
    await issueOrderInvoices(orderId);
  });

export const isDue = (
  { attempts, lastAttemptAt }: { attempts: number; lastAttemptAt: Date | null },
  now: Date,
): boolean => !lastAttemptAt || lastAttemptAt.getTime() + retryDelayMs(attempts) <= now.getTime();
