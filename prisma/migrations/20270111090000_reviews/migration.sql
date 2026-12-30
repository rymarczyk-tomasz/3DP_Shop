-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'REVIEW_REQUEST';

-- AlterEnum
ALTER TYPE "NotificationStatus" ADD VALUE 'WAITING';

-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'REVIEW_REQUEST';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN "reviewEmailAgreedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Review" ADD COLUMN "rejectionReason" TEXT,
ADD COLUMN "moderatedAt" TIMESTAMP(3),
ADD COLUMN "publishedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Review_status_createdAt_idx" ON "Review"("status", "createdAt");
