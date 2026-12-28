-- Stage 10b-2: the "W realizacji" e-mail and the product availability at the time of the order.

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'ORDER_IN_PROGRESS';

-- AlterTable: nullable without a default, so existing rows stay valid and the table is not rewritten.
ALTER TABLE "OrderItem" ADD COLUMN "availability" "ProductAvailability";

-- A READY product always had 2 dispatch days (src/lib/orders/dispatch-time.ts), so anything
-- longer was made to order. A row with 2 days could be either and stays unknown.
UPDATE "OrderItem" SET "availability" = 'MADE_TO_ORDER' WHERE "dispatchDays" > 2;
