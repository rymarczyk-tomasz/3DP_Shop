-- One attempt to buy the parcel at the broker. A retry after an unclear answer repeats its key.
ALTER TABLE "Order" ADD COLUMN "shippingAttemptKey" TEXT;
