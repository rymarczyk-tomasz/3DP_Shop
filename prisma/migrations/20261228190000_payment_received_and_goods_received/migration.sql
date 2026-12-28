-- Stage 10c: which payment paid the order, and when returned goods arrived. Both columns are
-- nullable; rows from before this migration stay empty.

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "receivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ReturnRequest" ADD COLUMN "goodsReceivedAt" TIMESTAMP(3);
