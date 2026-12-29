import { orderLinkContent } from "@/content/pl/order-link";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { OrderLinkEmail } from "@/lib/email/order-emails";
import { sendEmail } from "@/lib/email/render";
import { createOrderAccessToken, readOrderAccessToken } from "@/lib/orders/access-token";
import { orderPagePath, orderWithdrawalPath } from "@/lib/orders/order-path";
import { absoluteUrl } from "@/lib/seo/site";
import type { OrderLinkPurpose } from "@/lib/types/orders";

type Order = {
  id: string;
  accessTokenHash: string;
  accessTokenEncrypted: string | null;
  accessTokenExpiresAt: Date;
};

// The token of the links already sent, as long as they work. Only an expired one is replaced: a
// new token before that would break the link in the customer's earlier e-mails.
async function currentToken(order: Order, now: Date): Promise<string | null> {
  if (order.accessTokenExpiresAt > now) {
    const token = readOrderAccessToken(order, now);
    if (!token) console.error(`Order ${order.id}: the token of its link cannot be read`);
    return token;
  }
  const next = createOrderAccessToken(now);
  const { count } = await db.order.updateMany({
    // Another request may have renewed it, or the order may have been anonymised, meanwhile.
    where: { id: order.id, accessTokenHash: order.accessTokenHash, anonymizedAt: null },
    data: {
      accessTokenHash: next.tokenHash,
      accessTokenEncrypted: next.tokenEncrypted,
      accessTokenExpiresAt: next.expiresAt,
    },
  });
  return count === 1 ? next.token : null;
}

// Sends the link of an order to the address stored on it, when the number and the address belong
// together. Tells the caller nothing about it: the answer to the guest must not depend on that.
export async function sendOrderLink(
  {
    orderNumber,
    email,
    purpose,
  }: { orderNumber: number; email: string; purpose: OrderLinkPurpose },
  now = new Date(),
): Promise<void> {
  const order = await db.order.findFirst({
    where: { number: orderNumber, emailHmac: emailHmac(email), anonymizedAt: null },
    select: {
      id: true,
      email: true,
      accessTokenHash: true,
      accessTokenEncrypted: true,
      accessTokenExpiresAt: true,
    },
  });
  const token = order && (await currentToken(order, now));
  if (!order || !token) return;
  await sendEmail(
    order.email,
    orderLinkContent.email.subject(orderNumber),
    <OrderLinkEmail
      orderNumber={orderNumber}
      purpose={purpose}
      orderUrl={absoluteUrl(orderPagePath(token))}
      withdrawalUrl={absoluteUrl(orderWithdrawalPath(token))}
    />,
  );
}
