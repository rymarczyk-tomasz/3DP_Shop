import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { reportProblem, reportRecovery } from "@/lib/alerts/store";
import { db } from "@/lib/db";
import { withDeadline } from "@/lib/deadline";
import { markOrderPaid, type MarkOrderPaidResult, type PaymentAudit } from "@/lib/orders/mark-paid";
import { getPaymentProviderById, manualPaymentProviderId } from "@/lib/payments/registry";
import { isEventRecorded, recordEvent } from "@/lib/payments/webhook-events";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";

// A safety net for payment notifications that never arrive (docs/ARCHITECTURE.md, section 4).
// The shop asks the operator about a waiting payment; a paid one goes through markOrderPaid(),
// exactly like a notification, and shares its WebhookEvent id, so a notification arriving at
// the same time changes nothing a second time.

type OpenPayment = { id: string; provider: string; externalId: string | null };

export type ReconcileResult = MarkOrderPaidResult | "not_paid" | "unsupported" | "already_recorded";

export async function reconcilePayment(
  payment: OpenPayment,
  actorLabel: string,
  audit?: PaymentAudit,
): Promise<ReconcileResult> {
  const provider =
    payment.provider === manualPaymentProviderId ? null : getPaymentProviderById(payment.provider);
  if (!provider?.getPaymentStatus || !payment.externalId) {
    return "unsupported";
  }
  const status = await provider.getPaymentStatus(payment.externalId);
  if (status.kind !== "paid") {
    return "not_paid";
  }
  if (await isEventRecorded(provider.id, status.eventId)) {
    return "already_recorded";
  }
  const result = await markOrderPaid({
    payment: { provider: provider.id, externalId: payment.externalId },
    amountGross: status.amountGross,
    currency: status.currency,
    actorLabel,
    audit,
  });
  if (result !== "unknown_payment") {
    await recordEvent(provider.id, status.eventId);
  }
  return result;
}

const settled: ReconcileResult[] = [
  "paid",
  "late_payment_restored",
  "already_paid",
  "already_recorded",
];

// Asks about every waiting payment of one order, newest first, and stops at the first paid one.
// A payment with another amount than the order is reported too: the money is at the operator.
// Errors are left to the caller: expire-unpaid-orders then keeps the order for the next run.
export async function reconcileOrderPayments(
  orderId: string,
  actorLabel: string,
  audit?: PaymentAudit,
) {
  const payments = await db.payment.findMany({
    where: { orderId, status: PaymentStatus.PENDING, provider: { not: manualPaymentProviderId } },
    orderBy: { createdAt: "desc" },
    select: { id: true, provider: true, externalId: true },
  });
  let mismatch = false;
  for (const payment of payments) {
    const result = await reconcilePayment(payment, actorLabel, audit);
    if (settled.includes(result)) {
      return result;
    }
    mismatch ||= result === "amount_mismatch";
  }
  return mismatch ? ("amount_mismatch" as const) : ("not_paid" as const);
}

// Payments younger than this are left to the notification, which usually comes in seconds.
export const reconcileMinAgeMs = 3 * 60 * 1000;
// P24 repeats a notification for about 11 hours; a day covers that and a late customer.
const reconcileMaxAgeMs = 24 * 60 * 60 * 1000;
const batchSize = 25;
// The cron run stops starting new checks after this, so a slow operator cannot pile runs up.
const runBudgetMs = 60 * 1000;

// Cron job reconcile-payments.
// Customers may still fail to start a payment although old ones can be checked.
const quietMs = 60 * 60 * 1000;

export async function reconcileOpenPayments(
  now = new Date(),
): Promise<{ checked: number; paid: number; failed: number }> {
  const payments = await db.payment.findMany({
    where: {
      status: PaymentStatus.PENDING,
      provider: { not: manualPaymentProviderId },
      externalId: { not: null },
      createdAt: {
        lte: new Date(now.getTime() - reconcileMinAgeMs),
        gte: new Date(now.getTime() - reconcileMaxAgeMs),
      },
      order: { status: OrderStatus.AWAITING_PAYMENT },
    },
    orderBy: { createdAt: "asc" },
    take: batchSize,
    select: { id: true, provider: true, externalId: true },
  });

  const startedAt = Date.now();
  let checked = 0;
  let paid = 0;
  let failed = 0;
  for (const payment of payments) {
    if (Date.now() - startedAt > runBudgetMs) break;
    checked += 1;
    try {
      const result = await reconcilePayment(payment, "cron:reconcile-payments");
      if (result === "paid" || result === "late_payment_restored") paid += 1;
    } catch (error) {
      failed += 1;
      // Ids and the technical message only: no customer data.
      console.error(
        `reconcile-payments: payment ${payment.id} not checked`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  // One payment the operator does not know is not a failure of the operator.
  if (checked > 0 && failed === checked) await reportProblem("payments");
  if (checked > 0 && failed === 0) await reportRecovery("payments", new Date(), quietMs);
  return { checked, paid, failed };
}

// At most one operator call per order in this window, however often the page refreshes.
const pageCheck: RateLimitRule = { limit: 1, windowMs: 15 * 1000 };
// The page does not wait longer for a slow operator. The check goes on and still counts.
const pageCheckMs = 5_000;

// The order page asks once in a while, so a customer back from the operator sees "Opłacone"
// even when the notification is late (and a local run works without a tunnel).
export async function checkPaymentOnOrderPage(orderId: string, now = new Date()): Promise<void> {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { status: true } });
  if (order?.status !== OrderStatus.AWAITING_PAYMENT) {
    return;
  }
  const limit = await consumeRateLimit(`payment-check:order:${orderId}`, pageCheck, now);
  if (!limit.allowed) {
    return;
  }
  try {
    await withDeadline(reconcileOrderPayments(orderId, "order-page"), pageCheckMs);
  } catch (error) {
    // The page still renders; the cron job tries again.
    console.error(
      `Order page payment check failed for order ${orderId}`,
      error instanceof Error ? error.message : error,
    );
  }
}
