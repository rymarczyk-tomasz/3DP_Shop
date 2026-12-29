-- Stage 13: invoices and corrections issued by Fakturownia. Only additions; externalId and number
-- are empty until the document is issued.
CREATE TYPE "InvoiceStatus" AS ENUM ('PENDING', 'ISSUED', 'FAILED', 'CANCELLED');
CREATE TYPE "KsefStatus" AS ENUM ('PROCESSING', 'ACCEPTED', 'OFFLINE', 'REJECTED', 'DEMO');

ALTER TYPE "NotificationKind" ADD VALUE 'INVOICE_READY';
ALTER TYPE "NotificationKind" ADD VALUE 'ADMIN_INVOICE_PROBLEM';

ALTER TABLE "Invoice" ADD COLUMN "dedupeKey" TEXT,
ADD COLUMN "sequence" SERIAL NOT NULL,
ADD COLUMN "status" "InvoiceStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "provider" TEXT,
ADD COLUMN "issuedAt" TIMESTAMP(3),
ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN "leaseUntil" TIMESTAMP(3),
ADD COLUMN "requestedAt" TIMESTAMP(3),
ADD COLUMN "problem" TEXT,
ADD COLUMN "ksefStatus" "KsefStatus",
ADD COLUMN "ksefNumber" TEXT,
ADD COLUMN "ksefCheckedAt" TIMESTAMP(3),
ADD COLUMN "ksefSends" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "externalId" DROP NOT NULL,
ALTER COLUMN "number" DROP NOT NULL;

-- No earlier stage wrote invoices. A row that exists all the same has a number, so it is issued. Its
-- key is the one src/lib/invoices/queue.ts would give it; two invoices of one order stop the
-- migration at the unique index below.
UPDATE "Invoice" SET "status" = 'ISSUED', "issuedAt" = "createdAt",
  "dedupeKey" = CASE
    WHEN "kind" = 'INVOICE' THEN 'INVOICE:' || "orderId"
    WHEN "refundId" IS NOT NULL THEN 'CORRECTION:' || "refundId"
    ELSE "id"
  END;
ALTER TABLE "Invoice" ALTER COLUMN "dedupeKey" SET NOT NULL;

CREATE UNIQUE INDEX "Invoice_dedupeKey_key" ON "Invoice"("dedupeKey");
CREATE INDEX "Invoice_status_ksefStatus_idx" ON "Invoice"("status", "ksefStatus");
