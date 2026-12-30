import type { Prisma } from "@/generated/prisma/client";
import { emailHmac } from "@/lib/crypto";
import type { DbClient } from "@/lib/db";

// Which records belong to one customer. The export, the deletion and the panel all ask here, so
// none of them forgets something the others know about.

export type CustomerRecords = {
  orders: Prisma.OrderWhereInput;
  consents: Prisma.ConsentWhereInput;
  inquiries: Prisma.CustomRequestWhereInput;
  // What the address did as a guest; an account has a flag of its own.
  newsletter: Prisma.NewsletterSubscriberWhereInput;
};

// Orders placed without an account, by the pseudonym of the e-mail (Order.emailHmac).
export function guestOrdersOf(pseudonym: string) {
  return {
    userId: null,
    anonymizedAt: null,
    emailHmac: pseudonym,
  } satisfies Prisma.OrderWhereInput;
}

const guestConsentsOf = (pseudonym: string) =>
  ({ userId: null, emailHmac: pseudonym }) satisfies Prisma.ConsentWhereInput;

export function recordsOfGuest(pseudonym: string): CustomerRecords {
  return {
    orders: guestOrdersOf(pseudonym),
    consents: guestConsentsOf(pseudonym),
    inquiries: { emailHmac: pseudonym },
    newsletter: { emailHmac: pseudonym },
  };
}

// With a confirmed address also what the customer did signed out: such an order joins the account
// only at the next sign-in. Anyone can register an address they do not own, so an unconfirmed one
// proves nothing.
export function recordsOfAccount(user: {
  id: string;
  email: string;
  emailVerified: boolean;
}): CustomerRecords {
  const userId = user.id;
  if (!user.emailVerified) {
    // An inquiry and a guest on the newsletter list have no account, only an address.
    const none = { id: { in: [] } };
    return { orders: { userId }, consents: { userId }, inquiries: none, newsletter: none };
  }
  const pseudonym = emailHmac(user.email);
  return {
    orders: { OR: [{ userId }, guestOrdersOf(pseudonym)] },
    consents: { OR: [{ userId }, guestConsentsOf(pseudonym)] },
    inquiries: { emailHmac: pseudonym },
    newsletter: { emailHmac: pseudonym },
  };
}

// All consents of the customer. One given for a single order is known by the order alone
// (src/lib/reviews/request-consent.ts).
export async function consentsOf(
  client: DbClient,
  records: CustomerRecords,
): Promise<Prisma.ConsentWhereInput> {
  const orders = await client.order.findMany({ where: records.orders, select: { id: true } });
  const orderId = { in: orders.map(({ id }) => id) };
  return { OR: [records.consents, { userId: null, emailHmac: null, orderId }] };
}
