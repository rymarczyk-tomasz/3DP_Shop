-- Stage 10c: refunds and decisions about return requests. New columns are nullable or have a
-- constant default, so no table is rewritten and existing rows stay valid.

-- CreateEnum
CREATE TYPE "ReturnEvidence" AS ENUM ('GOODS', 'PROOF_OF_SENDING');

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'ORDER_REFUNDED';
ALTER TYPE "NotificationKind" ADD VALUE 'ADMIN_REFUND_PROBLEM';
ALTER TYPE "NotificationKind" ADD VALUE 'RETURN_ACCEPTED';
ALTER TYPE "NotificationKind" ADD VALUE 'RETURN_REJECTED';

-- AlterTable
ALTER TABLE "Refund" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN "leaseUntil" TIMESTAMP(3),
ADD COLUMN "overpayment" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "returnRequestId" TEXT,
ADD COLUMN "settledAt" TIMESTAMP(3),
ADD COLUMN "transferReference" TEXT;

-- The dashboard counts refunds by the settlement date from now on.
UPDATE "Refund" SET "settledAt" = "createdAt" WHERE "status" = 'SUCCEEDED';

-- AlterTable
ALTER TABLE "ReturnRequest" ADD COLUMN "decidedAt" TIMESTAMP(3),
ADD COLUMN "decisionMessage" TEXT,
ADD COLUMN "refundHeldAt" TIMESTAMP(3),
ADD COLUMN "returnEvidence" "ReturnEvidence",
ADD COLUMN "returnEvidenceAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Refund_returnRequestId_idx" ON "Refund"("returnRequestId");
CREATE INDEX "Refund_status_settledAt_idx" ON "Refund"("status", "settledAt");
CREATE INDEX "ReturnRequest_status_createdAt_idx" ON "ReturnRequest"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
