import type { Prisma } from "@/generated/prisma/client";
import { ReturnStatus } from "@/generated/prisma/enums";
import { availableReturnActions } from "@/lib/admin/available-return-actions";
import { shortCustomerName } from "@/lib/admin/dashboard-stats";
import { adminRefundsSelect, toAdminRefunds } from "@/lib/admin/refunds";
import { db } from "@/lib/db";
import { compareByDeadline, deadlineUrgency, returnDeadline } from "@/lib/returns/deadline";
import { deliveredAtFrom, lateWithdrawalAfter, readReturnedItems } from "@/lib/returns/eligibility";
import type {
  AdminReturnDetails,
  AdminReturnList,
  AdminReturnRow,
  ReturnTab,
} from "@/lib/types/admin-returns";

export const adminReturnsPageSize = 25;

const statusesOf: Record<ReturnTab, ReturnStatus[]> = {
  open: [ReturnStatus.NEW, ReturnStatus.ACCEPTED],
  closed: [ReturnStatus.REJECTED, ReturnStatus.REFUNDED],
};

const rowSelect = {
  number: true,
  type: true,
  status: true,
  createdAt: true,
  refundHeldAt: true,
  returnEvidenceAt: true,
  order: { select: { number: true, customerName: true } },
} satisfies Prisma.ReturnRequestSelect;

type Row = Prisma.ReturnRequestGetPayload<{ select: typeof rowSelect }>;

function toRow(request: Row, now: Date): AdminReturnRow {
  const deadline = returnDeadline(request);
  return {
    number: request.number,
    orderNumber: request.order.number,
    customerName: shortCustomerName(request.order.customerName),
    type: request.type,
    status: request.status,
    createdAt: request.createdAt,
    deadline:
      deadline && "day" in deadline
        ? { ...deadline, urgency: deadlineUrgency(deadline.day, now) }
        : deadline,
  };
}

// Every open request, the closest deadline first. The deadline follows from several columns, so
// it is sorted here; a shop of this size has at most dozens of them open.
export async function listOpenReturns(now = new Date()): Promise<AdminReturnRow[]> {
  const requests = await db.returnRequest.findMany({
    where: { status: { in: statusesOf.open } },
    select: rowSelect,
  });
  return requests.sort(compareByDeadline).map((request) => toRow(request, now));
}

// One page of a tab. A page past the end shows the last one.
export async function listAdminReturns(
  { tab, page }: { tab: ReturnTab; page: number },
  now = new Date(),
): Promise<AdminReturnList> {
  const [open, closedCount] = await Promise.all([
    listOpenReturns(now),
    db.returnRequest.count({ where: { status: { in: statusesOf.closed } } }),
  ]);
  const counts = { open: open.length, closed: closedCount };
  const totalPages = Math.max(Math.ceil(counts[tab] / adminReturnsPageSize), 1);
  const current = Math.min(page, totalPages);
  const skip = (current - 1) * adminReturnsPageSize;
  const returns =
    tab === "open"
      ? open.slice(skip, skip + adminReturnsPageSize)
      : (
          await db.returnRequest.findMany({
            where: { status: { in: statusesOf.closed } },
            orderBy: { number: "desc" },
            skip,
            take: adminReturnsPageSize,
            select: rowSelect,
          })
        ).map((request) => toRow(request, now));
  return { returns, tab, page: current, totalPages, counts };
}

// Everything the panel shows about one request. The caller has already checked the admin.
export async function getAdminReturn(
  number: number,
  now = new Date(),
): Promise<AdminReturnDetails | null> {
  const request = await db.returnRequest.findUnique({
    where: { number },
    select: {
      ...rowSelect,
      id: true,
      orderId: true,
      items: true,
      reason: true,
      decidedAt: true,
      decisionMessage: true,
      returnEvidence: true,
      goodsReceivedAt: true,
      refunds: { select: { status: true } },
      order: {
        select: {
          ...adminRefundsSelect,
          number: true,
          customerName: true,
          events: { where: { type: "STATUS_DELIVERED" }, select: { type: true, createdAt: true } },
        },
      },
    },
  });
  if (!request) return null;
  const { order } = request;
  const names = new Map(order.items.map(({ id, name }) => [id, name]));
  const refunds = toAdminRefunds(order, now);
  return {
    ...toRow(request, now),
    id: request.id,
    orderId: request.orderId,
    items: readReturnedItems(request.items).map((item) => ({
      ...item,
      name: names.get(item.orderItemId) ?? "",
    })),
    reason: request.reason,
    lateAfter: lateWithdrawalAfter(request, deliveredAtFrom(order.events)),
    decidedAt: request.decidedAt,
    decisionMessage: request.decisionMessage,
    refundHeldAt: request.refundHeldAt,
    returnEvidence: request.returnEvidence,
    // The day of what the panel names: the goods may have come after the proof.
    returnEvidenceAt: request.goodsReceivedAt ?? request.returnEvidenceAt,
    actions: availableReturnActions({ ...request, refundable: refunds.form !== null }),
    refunds: {
      ...refunds,
      refunds: refunds.refunds.filter(({ returnNumber }) => returnNumber === request.number),
    },
  };
}
