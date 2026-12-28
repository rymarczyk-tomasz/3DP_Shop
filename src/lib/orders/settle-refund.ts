import type { Prisma } from "@/generated/prisma/client";
import {
  NotificationKind,
  OrderStatus,
  PaymentStatus,
  ReturnStatus,
} from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { sumGrosze } from "@/lib/money";
import { refundNotificationKey, type RefundProblem } from "@/lib/notifications/keys";
import { deliver, notifySafely, type NotificationTarget } from "@/lib/notifications/orders";
import { mayBeResolvedAsFailed } from "@/lib/orders/refund-state";
import { canTransition, transitionOrder } from "@/lib/orders/status";

// The one path to a finished refund: the operator's answer, its notification, a bank transfer and
// the admin's own word all end here (docs/ARCHITECTURE.md, "Zwroty pieniędzy").

export type RefundReference = { refundId: string } | { provider: string; externalRefundId: string };

export type SettleRefundInput = {
  refund: RefundReference;
  outcome: "succeeded" | "failed";
  // Recorded in OrderEvent.actor: "webhook:<provider>", "admin:<user id>" or "cron:<job>".
  actorLabel: string;
  // The admin whose action led here. He sees the result on the screen, so he gets no e-mail.
  audit?: AuditActor;
  externalId?: string;
  // Refuses a refund that is finished or being sent right now. For the admin's own word only.
  onlyIdle?: boolean;
  now?: Date;
};

export type SettleRefundResult =
  "succeeded" | "failed" | "unchanged" | "busy" | "unanswered" | "unknown_refund";

const refundSelect = {
  id: true,
  orderId: true,
  paymentId: true,
  amountGross: true,
  overpayment: true,
  returnRequestId: true,
  externalId: true,
  status: true,
  leaseUntil: true,
  createdAt: true,
  lastAttemptAt: true,
  heldAt: true,
} satisfies Prisma.RefundSelect;

type RefundRow = Prisma.RefundGetPayload<{ select: typeof refundSelect }>;

type Settlement = { actorLabel: string; audit?: AuditActor };

export function refundNotification(
  { id, orderId }: { id: string; orderId: string },
  detail?: RefundProblem | "whole",
): NotificationTarget {
  const kind =
    detail && detail !== "whole"
      ? NotificationKind.ADMIN_REFUND_PROBLEM
      : NotificationKind.ORDER_REFUNDED;
  return {
    dedupeKey: refundNotificationKey(kind, id, detail),
    orderId,
    kind,
    returnRequestId: null,
  };
}

// Order first, then its payments: the same order in every function that changes both.
export async function lockOrderAndPayments(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<boolean> {
  const orders = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
  await tx.$queryRaw`SELECT 1 FROM "Payment" WHERE "orderId" = ${orderId} ORDER BY "id" FOR UPDATE`;
  return orders.length > 0;
}

// What a refund that went out changes. The caller holds the locks. Returns the e-mails to send
// after the commit; their rows are already saved for the retry job.
export async function completeRefund(
  tx: Prisma.TransactionClient,
  refund: Pick<
    RefundRow,
    "id" | "orderId" | "paymentId" | "amountGross" | "overpayment" | "returnRequestId"
  >,
  { actorLabel, audit, settledAt }: Settlement & { settledAt: Date },
): Promise<NotificationTarget[]> {
  const { orderId } = refund;
  await tx.refund.update({
    where: { id: refund.id },
    data: { status: PaymentStatus.SUCCEEDED, settledAt, leaseUntil: null },
  });
  const settled = await tx.refund.findMany({
    where: { orderId, status: PaymentStatus.SUCCEEDED },
    select: { paymentId: true, amountGross: true, overpayment: true },
  });
  const payment = await tx.payment.findUniqueOrThrow({
    where: { id: refund.paymentId },
    select: { amountGross: true },
  });
  const ofPayment = sumGrosze(
    settled
      .filter(({ paymentId }) => paymentId === refund.paymentId)
      .map(({ amountGross }) => amountGross),
  );
  await tx.payment.update({
    where: { id: refund.paymentId },
    data: {
      status:
        ofPayment >= payment.amountGross
          ? PaymentStatus.REFUNDED
          : PaymentStatus.PARTIALLY_REFUNDED,
    },
  });
  await tx.orderEvent.create({
    data: {
      orderId,
      type: "REFUND_SUCCEEDED",
      message: `refund ${refund.id}, ${refund.amountGross} grosze`,
      actor: actorLabel,
    },
  });

  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { status: true, totalGross: true, anonymizedAt: true },
  });
  // Sending a second payment back closes nothing: the order itself stays paid.
  const goods = sumGrosze(
    settled.filter(({ overpayment }) => !overpayment).map(({ amountGross }) => amountGross),
  );
  const closes =
    !refund.overpayment &&
    goods >= order.totalGross &&
    canTransition(order.status, OrderStatus.REFUNDED, "system");
  if (closes) {
    await transitionOrder(tx, {
      orderId,
      from: order.status,
      to: OrderStatus.REFUNDED,
      actor: "system",
      actorLabel,
    });
  }
  if (refund.returnRequestId) {
    await tx.returnRequest.updateMany({
      where: { id: refund.returnRequestId, status: ReturnStatus.ACCEPTED },
      data: { status: ReturnStatus.REFUNDED },
    });
  }
  // Stage 13: queue the corrective invoice of this refund here (Invoice.refundId), in the same
  // transaction. Refund.items and Refund.shippingGross hold its lines; an overpayment needs none.

  if (audit) {
    await recordAudit(tx, audit, {
      action: "order.refund_settle",
      entityType: "Order",
      entityId: orderId,
      before: { status: order.status },
      after: {
        status: closes ? OrderStatus.REFUNDED : order.status,
        refundId: refund.id,
        amountGross: refund.amountGross,
      },
    });
  }
  if (order.anonymizedAt) return [];
  const target = refundNotification(refund, closes ? "whole" : undefined);
  await tx.notification.createMany({ data: [target], skipDuplicates: true });
  return [target];
}

export async function deliverAll(targets: readonly NotificationTarget[]): Promise<void> {
  for (const target of targets) {
    await notifySafely(() => deliver(target));
  }
}

async function queueProblem(
  tx: Prisma.TransactionClient,
  refund: { id: string; orderId: string },
  problem: RefundProblem,
): Promise<NotificationTarget> {
  const target = refundNotification(refund, problem);
  await tx.notification.createMany({ data: [target], skipDuplicates: true });
  return target;
}

// Idempotent: the operator's answer and its notification may come twice and in any order. Money
// that went out wins over everything: "failed" never undoes it, and "succeeded" is recorded even
// after a failure.
export async function settleRefund({
  refund: reference,
  outcome,
  actorLabel,
  audit,
  externalId,
  onlyIdle = false,
  now = new Date(),
}: SettleRefundInput): Promise<SettleRefundResult> {
  const found = await db.refund.findFirst({
    where:
      "refundId" in reference
        ? { id: reference.refundId }
        : {
            payment: { provider: reference.provider },
            // An operator that takes our id as its own may answer before externalId is saved.
            OR: [{ externalId: reference.externalRefundId }, { id: reference.externalRefundId }],
          },
    select: { id: true, orderId: true },
  });
  if (!found) return "unknown_refund";

  const { result, emails } = await db.$transaction(
    async (tx): Promise<{ result: SettleRefundResult; emails: NotificationTarget[] }> => {
      await lockOrderAndPayments(tx, found.orderId);
      await tx.$queryRaw`SELECT 1 FROM "Refund" WHERE "id" = ${found.id} FOR UPDATE`;
      const refund = await tx.refund.findUniqueOrThrow({
        where: { id: found.id },
        select: refundSelect,
      });

      if (onlyIdle) {
        if (refund.status !== PaymentStatus.PENDING) return { result: "unchanged", emails: [] };
        if (refund.leaseUntil && refund.leaseUntil > now) return { result: "busy", emails: [] };
        if (outcome === "failed" && !mayBeResolvedAsFailed(refund, now)) {
          return { result: "unanswered", emails: [] };
        }
      }
      if (externalId && !refund.externalId) {
        await tx.refund.update({ where: { id: refund.id }, data: { externalId } });
      }

      if (outcome === "succeeded") {
        if (refund.status === PaymentStatus.SUCCEEDED) return { result: "unchanged", emails: [] };
        const emails = await completeRefund(tx, refund, { actorLabel, audit, settledAt: now });
        if (refund.status === PaymentStatus.FAILED) {
          // Its money was free for another refund in the meantime. One that still waits is not sent
          // any more, and one that may be at the operator already is marked as a possible second
          // payout. The owner gets one e-mail for each, or one about this refund alone.
          const pending = { orderId: refund.orderId, status: PaymentStatus.PENDING };
          const conflicting = await tx.refund.findMany({
            where: { ...pending, heldAt: null },
            select: { id: true, orderId: true },
          });
          // Also those already held: a confirmation given before this news no longer counts.
          await tx.refund.updateMany({ where: pending, data: { heldAt: now } });
          for (const other of conflicting) {
            emails.push(await queueProblem(tx, other, "conflict"));
          }
          if (conflicting.length === 0) {
            emails.push(await queueProblem(tx, refund, "paid_after_failure"));
          }
        }
        return { result: "succeeded", emails };
      }

      if (refund.status !== PaymentStatus.PENDING) return { result: "unchanged", emails: [] };
      await tx.refund.update({
        where: { id: refund.id },
        data: { status: PaymentStatus.FAILED, leaseUntil: null },
      });
      await tx.orderEvent.create({
        data: {
          orderId: refund.orderId,
          type: "REFUND_FAILED",
          message: `refund ${refund.id}, ${refund.amountGross} grosze`,
          actor: actorLabel,
        },
      });
      if (audit) {
        await recordAudit(tx, audit, {
          action: "order.refund_fail",
          entityType: "Order",
          entityId: refund.orderId,
          after: { refundId: refund.id, amountGross: refund.amountGross },
        });
        return { result: "failed", emails: [] };
      }
      return { result: "failed", emails: [await queueProblem(tx, refund, "failed")] };
    },
  );
  await deliverAll(emails);
  return result;
}
