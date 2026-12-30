import { reviewsPaths } from "@/content/pl/reviews";
import { openFromLink, sealForLink } from "@/lib/crypto";

// The link that takes back the wish for an e-mail about reviews. Like the one of the newsletter
// (src/lib/newsletter/links.ts): not stored, says nothing about the customer or the order, and can do
// nothing else.

const purpose = "review-request-withdrawal";

export const withdrawalPath = (orderId: string) =>
  `${reviewsPaths.withdrawal}/${sealForLink(purpose, orderId)}`;

// The id of the order, or null for a link the shop did not make.
export const readWithdrawalToken = (token: string): string | null => openFromLink(purpose, token);
