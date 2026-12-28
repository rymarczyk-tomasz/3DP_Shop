-- Stage 10b-2: set while the shop orders a parcel at the broker, so a number entered by hand at
-- the same time cannot leave a paid parcel nobody knows about.
ALTER TABLE "Order" ADD COLUMN "shippingStartedAt" TIMESTAMP(3);
