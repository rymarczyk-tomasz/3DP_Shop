import { PaymentStatus, type ReturnEvidence } from "@/generated/prisma/enums";

// Shared by the buttons of the panel and by the server, which checks them again under the lock.

// A refund of the request that is done or on its way.
export const hasActiveRefund = (refunds: readonly { status: PaymentStatus }[]): boolean =>
  refunds.some(({ status }) => status !== PaymentStatus.FAILED);

// Held until the goods or a proof of sending arrive. The admin may end the hold sooner.
export const isRefundOnHold = (request: {
  refundHeldAt: Date | null;
  returnEvidence: ReturnEvidence | null;
}): boolean => request.refundHeldAt !== null && request.returnEvidence === null;
