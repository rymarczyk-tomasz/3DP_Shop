import type { ReturnEvidence, ReturnStatus, ReturnType } from "@/generated/prisma/enums";
import type { DeadlineUrgency } from "@/lib/returns/deadline";
import type { AdminRefunds } from "@/lib/types/admin-refunds";

export type AdminReturnDeadline =
  { kind: "refund" | "reply"; day: string; urgency: DeadlineUrgency } | { kind: "held" };

export type AdminReturnRow = {
  number: number;
  orderNumber: number;
  // Shortened ("Marek W."); empty after the customer's data was removed.
  customerName: string;
  type: ReturnType;
  status: ReturnStatus;
  createdAt: Date;
  // null once nothing is left to do in time.
  deadline: AdminReturnDeadline | null;
};

export type ReturnTab = "open" | "closed";

export type AdminReturnList = {
  returns: AdminReturnRow[];
  tab: ReturnTab;
  page: number;
  totalPages: number;
  counts: Record<ReturnTab, number>;
};

export type AdminReturnActions = {
  decide: boolean;
  hold: boolean;
  resume: boolean;
  goodsArrived: boolean;
  proofOfSending: boolean;
  close: boolean;
  refund: boolean;
};

export type AdminReturnDetails = AdminReturnRow & {
  id: string;
  orderId: string;
  items: { orderItemId: string; name: string; quantity: number }[];
  reason: string | null;
  // A withdrawal made after its 14 days, counted from the delivery the shop knows about: the day
  // they ended.
  lateAfter: Date | null;
  decidedAt: Date | null;
  decisionMessage: string | null;
  refundHeldAt: Date | null;
  returnEvidence: ReturnEvidence | null;
  returnEvidenceAt: Date | null;
  actions: AdminReturnActions;
  refunds: AdminRefunds;
};
