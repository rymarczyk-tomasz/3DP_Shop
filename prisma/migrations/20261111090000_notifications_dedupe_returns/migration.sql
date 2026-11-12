-- Stage 8b-2: one e-mail per subject instead of one per order and kind, return request numbers,
-- and hard account deletion (no soft-delete column).

-- AlterEnum (PostgreSQL 12+ allows several values in one migration)
ALTER TYPE "NotificationKind" ADD VALUE 'RETURN_RECEIVED';
ALTER TYPE "NotificationKind" ADD VALUE 'ADMIN_RETURN_RECEIVED';

-- Notification: the old (orderId, kind) key becomes "<KIND>:order:<orderId>".
ALTER TABLE "Notification" ADD COLUMN "dedupeKey" TEXT,
ADD COLUMN "returnRequestId" TEXT;
UPDATE "Notification" SET "dedupeKey" = "kind"::text || ':order:' || "orderId";
ALTER TABLE "Notification" ALTER COLUMN "dedupeKey" SET NOT NULL;
DROP INDEX "Notification_orderId_kind_key";
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");
CREATE INDEX "Notification_orderId_idx" ON "Notification"("orderId");
CREATE INDEX "Notification_returnRequestId_idx" ON "Notification"("returnRequestId");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ReturnRequest: a number for the customer and an update time (existing rows get "now").
ALTER TABLE "ReturnRequest" ADD COLUMN "number" SERIAL NOT NULL,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "ReturnRequest" ALTER COLUMN "updatedAt" DROP DEFAULT;
CREATE UNIQUE INDEX "ReturnRequest_number_key" ON "ReturnRequest"("number");

-- User: accounts are deleted for good, with orders anonymised (docs/SECURITY.md, section 1).
ALTER TABLE "user" DROP COLUMN "deletedAt";
