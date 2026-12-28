import { PaymentStatus } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { deliver, notifySafely } from "@/lib/notifications/orders";
import { lockOrderAndPayments, refundNotification, settleRefund } from "@/lib/orders/settle-refund";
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
  | "skipped"
  // Not sent: an earlier refund went out after all, and the caller has not seen that.
  | "held"
  // No clear answer, and an earlier refund went out after all during the call. Not repeated.
  | "conflict"
  // The hold the admin has seen is gone, so somebody else has already decided.
  | "hold_changed"
  // Another refund took the payment; only the admin can decide what this one was for.
  | "no_money_left";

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

// Takes the lease. The locks make it wait for a settlement of the same order, which may hold this
// refund or leave no money for it.
async function claimRefund(
  refundId: string,
  { now, seenHeldAt, audit }: { now: Date; seenHeldAt: Date | null; audit?: AuditActor },
) {
  return db.$transaction(async (tx) => {
    const found = await tx.refund.findUnique({
      where: { id: refundId },
      select: { orderId: true, paymentId: true },
    });
    if (!found) return null;
    await lockOrderAndPayments(tx, found.orderId);
    // A late success sets the hold under the same lock, so this is the current one.
    const current = await tx.refund.findFirst({
      where: { id: refundId, ...openRefund },
      select: { heldAt: true, lastAttemptAt: true },
    });
    if (!current) return null;
    if (current.heldAt?.getTime() !== seenHeldAt?.getTime()) {
      return current.heldAt ? ("held" as const) : ("hold_changed" as const);
    }
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: found.paymentId },
      select: { amountGross: true },
    });
    const reserved = await tx.refund.aggregate({
      where: { paymentId: found.paymentId, status: { not: PaymentStatus.FAILED } },
      _sum: { amountGross: true },
    });
    if ((reserved._sum.amountGross ?? 0) > payment.amountGross) return "no_money_left" as const;
    const [claimed] = await tx.refund.updateManyAndReturn({
      where: {
        id: refundId,
        ...openRefund,
        // One call at a time: a second one could be refused because of the first.
        OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
      },
      data: {
        leaseUntil: new Date(now.getTime() + refundLeaseMs),
        lastAttemptAt: now,
        attempts: { increment: 1 },
        // Confirmed by the admin. Another late success would hold it again.
        heldAt: null,
      },
      select: {
        id: true,
        orderId: true,
        amountGross: true,
        attempts: true,
        payment: { select: { provider: true, externalId: true } },
      },
    });
    if (claimed && seenHeldAt && audit) {
      await recordAudit(tx, audit, {
        action: "order.refund_hold_override",
        entityType: "Order",
        entityId: found.orderId,
        after: { refundId, heldAt: seenHeldAt.toISOString() },
      });
    }
    return claimed ? { ...claimed, previousAttemptAt: current.lastAttemptAt } : null;
  });
}

export async function submitRefund(
  refundId: string,
  {
    actorLabel,
    audit,
    seenHeldAt = null,
  }: {
    actorLabel: string;
    audit?: AuditActor;
    // Refund.heldAt the admin saw and confirmed. Everyone else sends only a refund without a hold.
    seenHeldAt?: Date | null;
  },
): Promise<SubmitRefundResult> {
  const now = new Date();
  const refund = await claimRefund(refundId, { now, seenHeldAt, audit });
  if (typeof refund === "string") return refund;
  if (!refund) return "skipped";
  // The number of this call. Once the lease has run out and another call has begun, it differs,
  // and this one no longer decides anything alone.
  const ownCall = { id: refundId, attempts: refund.attempts };

  let answer: RefundResult;
  try {
    const provider = getPaymentProviderById(refund.payment.provider);
    if (!provider || !refund.payment.externalId) throw new Error("No operator for the payment");
    const stopped = await confirmDispatch(ownCall, refund.previousAttemptAt);
    if (stopped) return stopped;
    answer = await provider.refund({
      paymentExternalId: refund.payment.externalId,
      refundId,
      amountGross: refund.amountGross,
    });
  } catch (error) {
    console.error(`[refund] ${refundId}: operator call failed`, describeError(error));
    const [left] = await db.refund.updateManyAndReturn({
      where: ownCall,
      data: { leaseUntil: null },
      select: { heldAt: true },
    });
    // The owner has the e-mail about the conflict already, and nothing will be repeated.
    if (left?.heldAt) return "conflict";
    if (refund.attempts === refundAttemptsBeforeAlert) {
      await notifySafely(() => deliver(refundNotification(refund, "not_sent")));
    }
    return "not_sent";
  }

  const { externalRefundId: externalId } = answer;
  // An earlier call without an answer may have been the one the operator took, and this refusal
  // its echo. Its money stays reserved until a person has checked (resolve in the panel) or the
  // notification comes.
  const doubtful = answer.status === "failed" && refund.attempts > 1;
  if (answer.status === "pending" || doubtful) {
    // The notification or the admin may have been faster, or a newer call may be running, which
    // then brings the same answer.
    const { count } = await db.refund.updateMany({
      where: { ...ownCall, status: PaymentStatus.PENDING, externalId: null },
      data: { externalId, leaseUntil: null },
    });
    if (doubtful && count === 1) {
      await notifySafely(() => deliver(refundNotification(refund, "doubtful")));
    }
    return "pending";
  }
  // The newer call decides, and it takes any refusal as doubtful.
  if (answer.status === "failed" && !(await keepLease(ownCall))) return "skipped";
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

// The last check before the money may go out. A late success commits its hold on this row either
// before this update, which then sends nothing, or after it, which marks a refund that may be out
// already (settleRefund()). The call itself cannot be part of any lock.
async function confirmDispatch(
  ownCall: { id: string; attempts: number },
  previousAttemptAt: Date | null,
): Promise<"held" | "skipped" | null> {
  const { count } = await db.refund.updateMany({
    where: { ...ownCall, status: PaymentStatus.PENDING, externalId: null, heldAt: null },
    data: { leaseUntil: new Date(Date.now() + refundLeaseMs) },
  });
  if (count === 1) return null;
  // Nothing was sent, so this call must not look like one.
  const held = await db.refund.updateMany({
    where: { ...ownCall, status: PaymentStatus.PENDING, externalId: null },
    data: {
      leaseUntil: null,
      attempts: { decrement: 1 },
      lastAttemptAt: previousAttemptAt,
    },
  });
  return held.count === 1 ? "held" : "skipped";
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
    where: { ...openRefund, heldAt: null },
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
      if (result === "not_sent" || result === "conflict") refundsWaiting += 1;
      else if (result === "succeeded" || result === "pending" || result === "failed") {
        refundsSent += 1;
      }
    } catch (error) {
      refundsWaiting += 1;
      console.error(`[refund] ${id}: not retried`, error instanceof Error ? error.name : "unknown");
    }
  }
  return { refundsSent, refundsWaiting };
}
