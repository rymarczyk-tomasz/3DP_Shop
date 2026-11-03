-- The shop drops personal pickup, and the free shipping threshold moves to StoreSetting.
-- No order can use PICKUP yet, because checkout arrives in stage 6, so only these rows go.
DELETE FROM "ShippingMethod" WHERE "carrier" = 'PICKUP';
DELETE FROM "AutoPromotion" WHERE "kind" = 'FREE_SHIPPING_THRESHOLD';

-- AlterEnum
BEGIN;
CREATE TYPE "ShippingCarrier_new" AS ENUM ('INPOST_LOCKER', 'INPOST_COURIER', 'DPD');
ALTER TABLE "Order" ALTER COLUMN "shippingCarrier" TYPE "ShippingCarrier_new" USING ("shippingCarrier"::text::"ShippingCarrier_new");
ALTER TABLE "Shipment" ALTER COLUMN "carrier" TYPE "ShippingCarrier_new" USING ("carrier"::text::"ShippingCarrier_new");
ALTER TABLE "ShippingMethod" ALTER COLUMN "carrier" TYPE "ShippingCarrier_new" USING ("carrier"::text::"ShippingCarrier_new");
ALTER TYPE "ShippingCarrier" RENAME TO "ShippingCarrier_old";
ALTER TYPE "ShippingCarrier_new" RENAME TO "ShippingCarrier";
DROP TYPE "ShippingCarrier_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "PromotionKind_new" AS ENUM ('BUNDLE', 'SCHEDULED_SALE');
ALTER TABLE "AutoPromotion" ALTER COLUMN "kind" TYPE "PromotionKind_new" USING ("kind"::text::"PromotionKind_new");
ALTER TYPE "PromotionKind" RENAME TO "PromotionKind_old";
ALTER TYPE "PromotionKind_new" RENAME TO "PromotionKind";
DROP TYPE "PromotionKind_old";
COMMIT;

