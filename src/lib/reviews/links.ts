import { reviewsPaths } from "@/content/pl/reviews";
import { openFromLink, sealForLink } from "@/lib/crypto";

// The link that takes back the wish for an e-mail about reviews. Like the one of the newsletter
// (src/lib/newsletter/links.ts): not stored, says nothing about the customer or the order, and can do
// nothing else.

const purpose = "review-request-withdrawal";

// The pseudonym of the address the link was made for, so a link stops working for an order whose
// address was corrected. With an order it reaches that order alone.
export type WithdrawalScope = { emailHmac: string; orderId?: string };

const withdrawalPath = (value: string) =>
  `${reviewsPaths.withdrawal}/${sealForLink(purpose, value)}`;

// For the e-mail only: whoever has it reads the mailbox, so it speaks for all orders of the address.
export const mailboxWithdrawalPath = (emailHmac: string) => withdrawalPath(emailHmac);

// For the page of an order. Anyone can order with somebody else's address, so it proves nothing
// about the other orders.
export const orderWithdrawalPath = (order: { id: string; emailHmac: string }) =>
  withdrawalPath(`${order.emailHmac}:${order.id}`);

// Null for a link the shop did not make.
export function readWithdrawalToken(token: string): WithdrawalScope | null {
  const [emailHmac, orderId] = openFromLink(purpose, token)?.split(":") ?? [];
  return emailHmac ? { emailHmac, orderId } : null;
}
