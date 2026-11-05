/*
  Warnings:

  - You are about to drop the column `companyName` on the `Address` table. All the data in the column will be lost.
  - You are about to drop the column `isCompany` on the `Address` table. All the data in the column will be lost.
  - You are about to drop the column `nip` on the `Address` table. All the data in the column will be lost.
  - You are about to drop the column `pickupPointId` on the `Address` table. All the data in the column will be lost.
  - Added the required column `updatedAt` to the `Address` table without a default value. This is not possible if the table is not empty.
  - Made the column `name` on table `Address` required. This step will fail if there are existing NULL values in that column.
  - Made the column `street` on table `Address` required. This step will fail if there are existing NULL values in that column.
  - Made the column `postalCode` on table `Address` required. This step will fail if there are existing NULL values in that column.
  - Made the column `city` on table `Address` required. This step will fail if there are existing NULL values in that column.

*/
-- No code wrote Address before stage 8b, so the table holds no customer data to carry over.

-- DropForeignKey
ALTER TABLE "Address" DROP CONSTRAINT "Address_userId_fkey";

-- AlterTable
ALTER TABLE "Address" DROP COLUMN "companyName",
DROP COLUMN "isCompany",
DROP COLUMN "nip",
DROP COLUMN "pickupPointId",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "name" SET NOT NULL,
ALTER COLUMN "street" SET NOT NULL,
ALTER COLUMN "postalCode" SET NOT NULL,
ALTER COLUMN "city" SET NOT NULL;

-- AlterTable
ALTER TABLE "Consent" ADD COLUMN     "emailHmac" TEXT;

-- CreateTable
CREATE TABLE "SavedPickupPoint" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "carrier" "ShippingCarrier" NOT NULL,
    "provider" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "point" JSONB NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedPickupPoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nip" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "postalCode" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SavedPickupPoint_userId_carrier_pointId_key" ON "SavedPickupPoint"("userId", "carrier", "pointId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyProfile_userId_nip_key" ON "CompanyProfile"("userId", "nip");

-- CreateIndex
CREATE INDEX "Consent_emailHmac_idx" ON "Consent"("emailHmac");

-- AddForeignKey
ALTER TABLE "Address" ADD CONSTRAINT "Address_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedPickupPoint" ADD CONSTRAINT "SavedPickupPoint_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyProfile" ADD CONSTRAINT "CompanyProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Consents given at checkout take the e-mail pseudonym of their order. Sign-up consents written
-- before stage 8b stay without one (there is no production data yet).
UPDATE "Consent" c SET "emailHmac" = o."emailHmac" FROM "Order" o WHERE c."orderId" = o."id" AND c."emailHmac" IS NULL;
