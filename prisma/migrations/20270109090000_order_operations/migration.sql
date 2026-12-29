-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'ADMIN_NEW_ORDER';
ALTER TYPE "NotificationKind" ADD VALUE 'ADMIN_PARCEL_RETURNED';
ALTER TYPE "NotificationKind" ADD VALUE 'ADMIN_PARCEL_STUCK';

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN "statusChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "JobRun" (
    "job" TEXT NOT NULL,
    "lastSuccessAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobRun_pkey" PRIMARY KEY ("job")
);

-- CreateTable
CREATE TABLE "ShopAlert" (
    "kind" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "ShopAlert_pkey" PRIMARY KEY ("kind")
);
