import type { Prisma } from "@/generated/prisma/client";

// Cancelling an order frees its use of the discount code (docs/ARCHITECTURE.md, section 4).
export async function releaseDiscountRedemption(
  tx: Prisma.TransactionClient,
  orderId: string,
  now: Date,
): Promise<void> {
  const redemption = await tx.discountRedemption.findUnique({
    where: { orderId },
    select: { id: true, discountCodeId: true, releasedAt: true },
  });
  if (!redemption || redemption.releasedAt) {
    return;
  }
  await tx.discountRedemption.update({ where: { id: redemption.id }, data: { releasedAt: now } });
  await tx.discountCode.updateMany({
    where: { id: redemption.discountCodeId, usedCount: { gt: 0 } },
    data: { usedCount: { decrement: 1 } },
  });
}

// A late payment takes the use back, even beyond the code's limit: the customer paid that price.
export async function restoreDiscountRedemption(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<boolean> {
  const redemption = await tx.discountRedemption.findUnique({
    where: { orderId },
    select: { id: true, discountCodeId: true, releasedAt: true },
  });
  if (!redemption?.releasedAt) {
    return false;
  }
  await tx.discountRedemption.update({ where: { id: redemption.id }, data: { releasedAt: null } });
  await tx.discountCode.update({
    where: { id: redemption.discountCodeId },
    data: { usedCount: { increment: 1 } },
  });
  return true;
}
