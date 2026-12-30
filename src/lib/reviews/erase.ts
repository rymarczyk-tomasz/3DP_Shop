import type { Prisma } from "@/generated/prisma/client";
import { ReviewStatus } from "@/generated/prisma/enums";

// What happens to the reviews when the personal data of their orders goes. A published one stays
// with its rating and text, without the name and the account, so the average stays true; one the
// shop never showed, or took down, is deleted. Returns how many published ones lost their name: the
// product pages show it until they are made again.
export async function eraseReviews(
  tx: Prisma.TransactionClient,
  order: Prisma.OrderWhereInput,
): Promise<{ deleted: number; anonymized: number }> {
  const deleted = await tx.review.deleteMany({
    where: { order, status: { not: ReviewStatus.APPROVED } },
  });
  const anonymized = await tx.review.updateMany({
    where: { order, OR: [{ authorName: { not: "" } }, { userId: { not: null } }] },
    data: { authorName: "", userId: null },
  });
  return { deleted: deleted.count, anonymized: anonymized.count };
}
