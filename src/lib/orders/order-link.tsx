import { orderLinkContent } from "@/content/pl/order-link";
import type { Prisma } from "@/generated/prisma/client";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { OrderLinkEmail } from "@/lib/email/order-emails";
import { sendEmail } from "@/lib/email/render";
import { createOrderAccessToken, readOrderAccessToken } from "@/lib/orders/access-token";
import { orderPagePath, orderWithdrawalPath } from "@/lib/orders/order-path";
import { absoluteUrl } from "@/lib/seo/site";
import type { OrderLinkPurpose } from "@/lib/types/orders";

const tokenFields = {
  id: true,
  accessTokenHash: true,
  accessTokenEncrypted: true,
  accessTokenExpiresAt: true,
} satisfies Prisma.OrderSelect;

type Order = Prisma.OrderGetPayload<{ select: typeof tokenFields }>;
type Link = { token: string; validUntil: Date };

function workingLink(order: Order, now: Date): Link | null {
  const token = readOrderAccessToken(order, now);
  if (!token) console.error(`Order ${order.id}: the token of its link cannot be read`);
  return token ? { token, validUntil: order.accessTokenExpiresAt } : null;
}

// The link already sent, as long as it works. Only an expired one is replaced: a new token before
// that would break the link in the customer's earlier e-mails.
async function currentLink(order: Order, now: Date): Promise<Link | null> {
  if (order.accessTokenExpiresAt > now) return workingLink(order, now);
  const next = createOrderAccessToken(now);
  const { count } = await db.order.updateMany({
    where: { id: order.id, accessTokenHash: order.accessTokenHash, anonymizedAt: null },
    data: {
      accessTokenHash: next.tokenHash,
      accessTokenEncrypted: next.tokenEncrypted,
      accessTokenExpiresAt: next.expiresAt,
    },
  });
  if (count === 1) return { token: next.token, validUntil: next.expiresAt };
  // Another request renewed it first, or the customer's data was removed.
  const renewed = await db.order.findFirst({
    where: { id: order.id, anonymizedAt: null },
    select: tokenFields,
  });
  return renewed && workingLink(renewed, now);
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
    select: { ...tokenFields, email: true },
  });
  const link = order && (await currentLink(order, now));
  if (!order || !link) return;
  await sendEmail(
    order.email,
    orderLinkContent.email.subject(orderNumber),
    <OrderLinkEmail
      orderNumber={orderNumber}
      purpose={purpose}
      validUntil={link.validUntil}
      orderUrl={absoluteUrl(orderPagePath(link.token))}
      withdrawalUrl={absoluteUrl(orderWithdrawalPath(link.token))}
    />,
  );
}
