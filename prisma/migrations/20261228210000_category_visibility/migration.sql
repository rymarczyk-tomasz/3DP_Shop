-- Stage 11a: whether a category is in the shop navigation and on the home page. Existing
-- categories stay visible in both.
-- AlterTable
ALTER TABLE "Category" ADD COLUMN "showInNav" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "showOnHome" BOOLEAN NOT NULL DEFAULT true;
