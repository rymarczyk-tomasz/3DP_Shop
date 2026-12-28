-- Stage 10c: a refund the shop must not send on its own, because an earlier one went out after all.
-- AlterTable
ALTER TABLE "Refund" ADD COLUMN "heldAt" TIMESTAMP(3);
