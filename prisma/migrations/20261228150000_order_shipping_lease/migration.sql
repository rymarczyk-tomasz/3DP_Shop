-- Stage 10b-2: "a broker call is running" and "a broker call ended without a clear answer" are two
-- different things. The claim from the previous migration becomes the end of the lease; an old
-- value lies in the past and counts as an expired lease.
ALTER TABLE "Order" RENAME COLUMN "shippingStartedAt" TO "shippingLeaseUntil";
ALTER TABLE "Order" ADD COLUMN "shippingLeaseToken" TEXT,
ADD COLUMN "shippingUncertainAt" TIMESTAMP(3);

-- A parcel ordered at the broker that the order does not hold.
ALTER TYPE "NotificationKind" ADD VALUE 'ADMIN_UNRECORDED_PARCEL';
