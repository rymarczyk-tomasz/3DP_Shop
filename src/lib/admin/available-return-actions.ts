import { PaymentStatus, ReturnEvidence, ReturnStatus, ReturnType } from "@/generated/prisma/enums";
import type { AdminReturnActions } from "@/lib/types/admin-returns";

// Which buttons the panel shows. The server checks every action again under a lock.
export function availableReturnActions(request: {
  type: ReturnType;
  status: ReturnStatus;
  refundHeldAt: Date | null;
  returnEvidence: ReturnEvidence | null;
  // Refunds of this request that did not fail.
  refunds: readonly { status: PaymentStatus }[];
  refundable: boolean;
}): AdminReturnActions {
  const { type, status, refundHeldAt, returnEvidence, refunds, refundable } = request;
  const accepted = status === ReturnStatus.ACCEPTED;
  const openWithdrawal =
    type === ReturnType.WITHDRAWAL && (status === ReturnStatus.NEW || accepted);
  const started = refunds.some((refund) => refund.status !== PaymentStatus.FAILED);
  return {
    decide: status === ReturnStatus.NEW,
    hold: openWithdrawal && !refundHeldAt && !returnEvidence && !started,
    resume: openWithdrawal && refundHeldAt !== null && !returnEvidence,
    goodsArrived: openWithdrawal && returnEvidence !== ReturnEvidence.GOODS,
    proofOfSending: openWithdrawal && returnEvidence === null,
    close: accepted && !started,
    refund: accepted && !started && refundable,
  };
}
