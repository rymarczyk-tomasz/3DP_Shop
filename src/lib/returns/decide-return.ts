import type { Prisma } from "@/generated/prisma/client";
import {
  NotificationKind,
  PaymentStatus,
  ReturnEvidence,
  ReturnStatus,
  ReturnType,
} from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { returnNotificationKey } from "@/lib/notifications/keys";
import { hasActiveRefund } from "@/lib/returns/refund-rules";
import { deliverReturnNotifications, notifySafely } from "@/lib/notifications/orders";

// What the admin decides about a withdrawal or a complaint. NEW → ACCEPTED or REJECTED, then
// ACCEPTED → REFUNDED ("Rozliczone") by a refund (completeRefund()) or by hand, for example after
// a replacement.

export type ReturnChangeResult = "changed" | "not_found" | "not_allowed";

type AdminChange = { actorLabel: string; audit: AuditActor };

const requestSelect = {
  id: true,
  orderId: true,
  type: true,
  status: true,
  refundHeldAt: true,
  returnEvidence: true,
  returnEvidenceAt: true,
  order: { select: { anonymizedAt: true } },
  refunds: { select: { status: true } },
} satisfies Prisma.ReturnRequestSelect;

type RequestRow = Prisma.ReturnRequestGetPayload<{ select: typeof requestSelect }>;

type Change = {
  data: Prisma.ReturnRequestUpdateInput;
  // OrderEvent.type and AuditLog.action.
  event: string;
  action: string;
  after: Prisma.InputJsonObject;
  notification?: NotificationKind;
};

// One change of one request, under the lock of its order: a refund of the same request and
// another admin wait here.
async function changeReturn(
  id: string,
  { actorLabel, audit }: AdminChange,
  decide: (request: RequestRow) => Change | null,
): Promise<ReturnChangeResult> {
  const found = await db.returnRequest.findUnique({ where: { id }, select: { orderId: true } });
  if (!found) return "not_found";
  const outcome = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${found.orderId} FOR UPDATE`;
    const request = await tx.returnRequest.findUniqueOrThrow({
      where: { id },
      select: requestSelect,
    });
    const change = decide(request);
    if (!change) return null;
    await tx.returnRequest.update({ where: { id }, data: change.data });
    await tx.orderEvent.create({
      data: { orderId: request.orderId, type: change.event, actor: actorLabel },
    });
    await recordAudit(tx, audit, {
      action: change.action,
      entityType: "ReturnRequest",
      entityId: id,
      before: { status: request.status },
      after: change.after,
    });
    if (change.notification && !request.order.anonymizedAt) {
      await tx.notification.createMany({
        data: [
          {
            dedupeKey: returnNotificationKey(change.notification, id),
            orderId: request.orderId,
            returnRequestId: id,
            kind: change.notification,
          },
        ],
        skipDuplicates: true,
      });
    }
    return change;
  });
  if (!outcome) return "not_allowed";
  if (outcome.notification) await notifySafely(() => deliverReturnNotifications(id));
  return "changed";
}

export function decideReturn(
  id: string,
  { accept, message, now = new Date() }: { accept: boolean; message: string; now?: Date },
  change: AdminChange,
): Promise<ReturnChangeResult> {
  const status = accept ? ReturnStatus.ACCEPTED : ReturnStatus.REJECTED;
  return changeReturn(id, change, (request) =>
    request.status === ReturnStatus.NEW
      ? {
          data: {
            status,
            decidedAt: now,
            decisionMessage: request.order.anonymizedAt ? null : message,
          },
          event: `RETURN_${status}`,
          action: accept ? "return.accept" : "return.reject",
          // Never the message: it is a letter to the customer.
          after: { status },
          notification: accept
            ? NotificationKind.RETURN_ACCEPTED
            : NotificationKind.RETURN_REJECTED,
        }
      : null,
  );
}

const isOpenWithdrawal = ({ type, status }: RequestRow) =>
  type === ReturnType.WITHDRAWAL &&
  (status === ReturnStatus.NEW || status === ReturnStatus.ACCEPTED);

// Holding the refund until the goods or a proof of sending arrive, or ending that.
export function holdReturnRefund(
  id: string,
  { hold, now = new Date() }: { hold: boolean; now?: Date },
  change: AdminChange,
): Promise<ReturnChangeResult> {
  return changeReturn(id, change, (request) =>
    isOpenWithdrawal(request) &&
    !request.returnEvidenceAt &&
    // Nothing is left to hold once the money is on its way.
    !(hold && hasActiveRefund(request.refunds)) &&
    (request.refundHeldAt !== null) !== hold
      ? {
          data: { refundHeldAt: hold ? now : null },
          event: hold ? "RETURN_REFUND_HELD" : "RETURN_REFUND_RESUMED",
          action: "return.refund_hold",
          after: { status: request.status, held: hold },
        }
      : null,
  );
}

export function recordReturnEvidence(
  id: string,
  { evidence, now = new Date() }: { evidence: ReturnEvidence; now?: Date },
  change: AdminChange,
): Promise<ReturnChangeResult> {
  return changeReturn(id, change, (request) => {
    // The goods may still come after the proof. The first evidence already set the deadline.
    const first = request.returnEvidence === null;
    const goodsAfterProof =
      request.returnEvidence === ReturnEvidence.PROOF_OF_SENDING &&
      evidence === ReturnEvidence.GOODS;
    if (!isOpenWithdrawal(request) || !(first || goodsAfterProof)) return null;
    return {
      data: {
        returnEvidence: evidence,
        returnEvidenceAt: request.returnEvidenceAt ?? now,
        ...(evidence === ReturnEvidence.GOODS ? { goodsReceivedAt: now } : {}),
      },
      event: `RETURN_EVIDENCE_${evidence}`,
      action: "return.evidence",
      after: { status: request.status, evidence },
    };
  });
}

// "Rozliczone" without a refund from the panel: a repair, a replacement, or money sent before.
export function closeReturn(id: string, change: AdminChange): Promise<ReturnChangeResult> {
  return changeReturn(id, change, (request) =>
    request.status === ReturnStatus.ACCEPTED &&
    !request.refunds.some(({ status }) => status === PaymentStatus.PENDING)
      ? {
          data: { status: ReturnStatus.REFUNDED },
          event: "RETURN_CLOSED",
          action: "return.close",
          after: { status: ReturnStatus.REFUNDED },
        }
      : null,
  );
}
