import type { Prisma } from "@/generated/prisma/client";
import { ConsentType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { reviewRequestConsentVersion } from "@/lib/legal/documents";
import { readWithdrawalToken } from "@/lib/reviews/links";

// The consent to an e-mail asking for a review. The order holds the state, Consent the history.
// The rows have the order alone and neither the account nor emailHmac: the customer is known from
// the order (Order.emailHmac outlives its personal data), and a version of the shop from before
// this consent, which cannot read its type, never comes across them.

const evidence = (orderId: string, granted: boolean, source: string) => ({
  type: ConsentType.REVIEW_REQUEST,
  granted,
  documentVersion: reviewRequestConsentVersion,
  source,
  orderId,
});

export async function recordReviewConsent(
  tx: Prisma.TransactionClient,
  orderId: string,
  source: string,
): Promise<void> {
  await tx.consent.create({ data: evidence(orderId, true, source) });
}

export const reviewWithdrawalSource = "review-request-link";

// Ends the wish for every order of the customer, not only the one the link came with. False for a
// link the shop did not make; true also when there is nothing left to take back.
export async function withdrawReviewRequests(token: string): Promise<boolean> {
  const orderId = readWithdrawalToken(token);
  if (!orderId) return false;
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { emailHmac: true },
    });
    if (!order) return false;
    const orders = await tx.order.updateManyAndReturn({
      where: { emailHmac: order.emailHmac, reviewEmailAgreedAt: { not: null } },
      data: { reviewEmailAgreedAt: null },
      select: { id: true },
    });
    await tx.consent.createMany({
      data: orders.map(({ id }) => evidence(id, false, reviewWithdrawalSource)),
    });
    return true;
  });
}
