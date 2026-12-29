-- Stage 12a: promotions and discount codes in the panel. "savedAt" is the version a form was opened
-- with. "promotionDiscounts" is the snapshot of the bundle discounts; older orders had none.
ALTER TABLE "DiscountCode" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "AutoPromotion" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "Order" ADD COLUMN "promotionDiscounts" JSONB;
