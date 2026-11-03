-- Stage 6: provider-agnostic payments and shipments, pickup point snapshots, guest order access
-- and per-customer discount limits. No orders exist before this stage, so the new required
-- columns need no backfill.

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('ONLINE', 'BLIK', 'BANK_TRANSFER', 'COD');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('CREATED', 'IN_TRANSIT', 'READY_FOR_PICKUP', 'DELIVERED', 'RETURNED', 'EXCEPTION');

-- DropIndex
DROP INDEX "Payment_externalId_key";

-- AlterTable
ALTER TABLE "Address" RENAME COLUMN "inpostPointId" TO "pickupPointId";

-- AlterTable
ALTER TABLE "DiscountRedemption" ADD COLUMN     "releasedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Order" RENAME COLUMN "inpostPointId" TO "pickupPointId";
ALTER TABLE "Order" ADD COLUMN     "accessTokenEncrypted" TEXT,
ADD COLUMN     "emailHmac" TEXT NOT NULL,
ADD COLUMN     "paymentMethod" "PaymentMethod" NOT NULL,
ADD COLUMN     "pickupPoint" JSONB;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "method" "PaymentMethod" NOT NULL,
DROP COLUMN "provider",
ADD COLUMN     "provider" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "provider" TEXT NOT NULL,
ADD COLUMN     "trackingUrl" TEXT,
DROP COLUMN "status",
ADD COLUMN     "status" "ShipmentStatus" NOT NULL DEFAULT 'CREATED';

-- DropEnum
DROP TYPE "PaymentProvider";

-- CreateIndex
CREATE INDEX "Order_emailHmac_idx" ON "Order"("emailHmac");

-- CreateIndex
CREATE INDEX "Order_accessTokenExpiresAt_idx" ON "Order"("accessTokenExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_externalId_key" ON "Payment"("provider", "externalId");

-- Order numbers start at 1001, so the first customers do not see order no. 1.
SELECT setval(pg_get_serial_sequence('"Order"', 'number'), 1000, true)
WHERE NOT EXISTS (SELECT 1 FROM "Order");
