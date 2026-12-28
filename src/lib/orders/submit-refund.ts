import { PaymentStatus } from "@/generated/prisma/enums";
import type { AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { deliver, notifySafely } from "@/lib/notifications/orders";
import { refundNotification, settleRefund } from "@/lib/orders/settle-refund";
import { getPaymentProviderById, manualPaymentProviderId } from "@/lib/payments/registry";
import type { RefundResult } from "@/lib/payments/types";

// Calls to the operator about a saved refund, always outside a transaction and always with the
// same Refund.id, which the operator treats as the idempotency key.

// Longer than the module may take: Przelewy24 makes two calls of up to 20 seconds.
export const refundLeaseMs = 2 * 60 * 1000;
// After so many calls without an answer the owner gets an e-mail. The job goes on.
export const refundAttemptsBeforeAlert = 5;

const minuteMs = 60 * 1000;
const maxDelayMs = 6 * 60 * minuteMs;

export function refundRetryDelayMs(attempts: number): number {
  return Math.min(2 ** attempts * minuteMs, maxDelayMs);
}

export type SubmitRefundResult =
  // The money is out.
  | "succeeded"
  // The operator took it and will send a notification.
  | "pending"
  | "failed"
  // No clear answer: the refund waits for another call.
  | "not_sent"
  // Finished, already taken by the operator, or being sent by another request.
  | "skipped";

const openRefund = {
  status: PaymentStatus.PENDING,
  externalId: null,
  payment: { provider: { not: manualPaymentProviderId } },
} as const;

// The class and the technical codes only: an operator's message may quote what was sent.
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const { status } = error as Error & { status?: unknown };
  return typeof status === "number" ? `${error.name} ${status}` : error.name;
}

export async function submitRefund(
  refundId: string,
  { actorLabel, audit }: { actorLabel: string; audit?: AuditActor },
): Promise<SubmitRefundResult> {
  const now = new Date();
  // One call at a time: a second one could be refused because of the first.
  const [refund] = await db.refund.updateManyAndReturn({
    where: {
      id: refundId,
      ...openRefund,
      OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
    },
    data: {
      leaseUntil: new Date(now.getTime() + refundLeaseMs),
      lastAttemptAt: now,
      attempts: { increment: 1 },
    },
    select: {
      id: true,
      orderId: true,
      amountGross: true,
      attempts: true,
      payment: { select: { provider: true, externalId: true } },
    },
  });
  if (!refund) return "skipped";
  // The number of this call. Once the lease has run out and another call has begun, it differs,
  // and this one no longer decides anything alone.
  const ownCall = { id: refundId, attempts: refund.attempts };

  let answer: RefundResult;
  try {
    const provider = getPaymentProviderById(refund.payment.provider);
    if (!provider || !refund.payment.externalId) throw new Error("No operator for the payment");
    answer = await provider.refund({
      paymentExternalId: refund.payment.externalId,
      refundId,
      amountGross: refund.amountGross,
    });
  } catch (error) {
    console.error(`[refund] ${refundId}: operator call failed`, describeError(error));
    await db.refund.updateMany({ where: ownCall, data: { leaseUntil: null } });
    if (refund.attempts === refundAttemptsBeforeAlert) {
      await notifySafely(() => deliver(refundNotification(refund, "not_sent")));
    }
    return "not_sent";
  }

  const { externalRefundId: externalId } = answer;
  // An earlier call without an answer may have been the one the operator took, and this refusal
  // its echo. Its money stays reserved until a person has checked (resolve in the panel) or the
  // notification comes.
  const doubtful =
    answer.status === "failed" && (refund.attempts > 1 || !(await keepLease(ownCall)));
  if (answer.status === "pending" || doubtful) {
    // Never touches the status: the notification may have been faster.
    await db.refund.updateMany({
      where: { id: refundId, externalId: null },
      data: { externalId, leaseUntil: null },
    });
    if (doubtful) await notifySafely(() => deliver(refundNotification(refund, "doubtful")));
    return "pending";
  }
  const result = await settleRefund({
    refund: { refundId },
    outcome: answer.status === "succeeded" ? "succeeded" : "failed",
    externalId,
    actorLabel,
    audit,
  });
  // "unchanged": the notification or the admin was faster.
  return result === "succeeded" || result === "failed" ? result : "skipped";
}

// false when another call has begun since.
async function keepLease(ownCall: { id: string; attempts: number }): Promise<boolean> {
  const { count } = await db.refund.updateMany({
    where: ownCall,
    data: { leaseUntil: new Date(Date.now() + refundLeaseMs) },
  });
  return count === 1;
}

// Like reconcile-payments: a slow operator cannot pile runs up.
const runBudgetMs = 60 * 1000;

// Part of the retry-post-payment job: refunds whose call to the operator did not go through, or
// whose process stopped between saving the refund and making the call.
export async function retryRefunds(
  now = new Date(),
): Promise<{ refundsSent: number; refundsWaiting: number }> {
  const open = await db.refund.findMany({
    // Every open one: a limit could hide a refund that is due behind those that still wait.
    where: openRefund,
    orderBy: [{ lastAttemptAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    select: { id: true, attempts: true, lastAttemptAt: true, createdAt: true },
  });
  const startedAt = Date.now();
  let refundsSent = 0;
  let refundsWaiting = 0;
  for (const { id, attempts, lastAttemptAt, createdAt } of open) {
    const dueAt = (lastAttemptAt ?? createdAt).getTime() + refundRetryDelayMs(attempts);
    if (dueAt > now.getTime()) {
      refundsWaiting += 1;
      continue;
    }
    if (Date.now() - startedAt > runBudgetMs) break;
    try {
      const result = await submitRefund(id, { actorLabel: "cron:retry-post-payment" });
      if (result === "not_sent") refundsWaiting += 1;
      else if (result !== "skipped") refundsSent += 1;
    } catch (error) {
      refundsWaiting += 1;
      console.error(`[refund] ${id}: not retried`, error instanceof Error ? error.name : "unknown");
    }
  }
  return { refundsSent, refundsWaiting };
}
