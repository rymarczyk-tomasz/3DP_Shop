import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { ConsentType, OrderStatus, ReturnStatus, Role } from "@/generated/prisma/enums";
import { emailHmac, purposeHmac, safeEqual } from "@/lib/crypto";
import { db } from "@/lib/db";
import { isDeletionToken } from "@/lib/account/deletion-token";
import { recordsOfAccount, recordsOfGuest } from "@/lib/account/customer-records";
import { eraseInquiries } from "@/lib/inquiries/inquiries";
import { removeInquiryPhotos } from "@/lib/inquiries/photos";
import { recordNewsletterConsent } from "@/lib/newsletter/subscription";
import { anonymizeOrder } from "@/lib/orders/anonymize";

// Account deletion (stage 8b-2), entirely the shop's own flow: Better Auth's /delete-user stays
// disabled, because it deletes the user outside our transaction. Here the token check, the
// blockers, the anonymisation and the deletion of the user row are one transaction: either the
// account is gone with everything settled, or nothing changed. The panel erases customers with and
// without an account through the same functions (src/lib/admin/customer-actions.ts, stage 12c).

export const deletionTokenLifetimeMs = 60 * 60 * 1000;

const identifierPrefix = "delete-account:";

// Stored instead of the token. Its own HMAC purpose, so the value matches nothing else
// (not emailHmac, not a session or order token).
function tokenIdentifier(token: string): string {
  return `${identifierPrefix}${purposeHmac("delete-account-token", token)}`;
}

export type DeletionBlocker = "admin" | "active_orders" | "open_returns";

const activeOrderStatuses: OrderStatus[] = [
  OrderStatus.NEW,
  OrderStatus.AWAITING_PAYMENT,
  OrderStatus.PAID,
  OrderStatus.IN_PROGRESS,
  OrderStatus.SHIPPED,
];
const openReturnStatuses: ReturnStatus[] = [ReturnStatus.NEW, ReturnStatus.ACCEPTED];

async function findOrderBlocker(
  client: Prisma.TransactionClient,
  orders: Prisma.OrderWhereInput,
): Promise<"active_orders" | "open_returns" | null> {
  const activeOrders = await client.order.count({
    where: { AND: [orders, { status: { in: activeOrderStatuses } }] },
  });
  if (activeOrders > 0) return "active_orders";
  const openReturns = await client.returnRequest.count({
    where: { order: orders, status: { in: openReturnStatuses } },
  });
  return openReturns > 0 ? "open_returns" : null;
}

// Why the account cannot be deleted right now, or null.
export async function findDeletionBlocker(
  client: Prisma.TransactionClient,
  userId: string,
): Promise<DeletionBlocker | null> {
  const user = await client.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, email: true, emailVerified: true },
  });
  if (!user) return null;
  if (user.role === Role.ADMIN) return "admin";
  return findOrderBlocker(client, recordsOfAccount(user).orders);
}

// The same for the orders of a customer without an account.
export function findGuestDeletionBlocker(client: Prisma.TransactionClient, pseudonym: string) {
  return findOrderBlocker(client, recordsOfGuest(pseudonym).orders);
}

// A fresh one-time token; an earlier pending one of this account stops working.
export async function createDeletionToken(userId: string, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.verification.deleteMany({
      where: { value: userId, identifier: { startsWith: identifierPrefix } },
    }),
    db.verification.create({
      data: {
        id: randomUUID(),
        identifier: tokenIdentifier(token),
        value: userId,
        expiresAt: new Date(now.getTime() + deletionTokenLifetimeMs),
      },
    }),
  ]);
  return token;
}

type DeletionRefusal = DeletionBlocker | "not_found" | "invalid_token";

// Rolls the transaction back; the caller turns the code into an answer.
export class DeletionRefusedError extends Error {
  constructor(readonly code: DeletionRefusal) {
    super(`Deletion refused: ${code}`);
    this.name = "DeletionRefusedError";
  }
}

// Removes the personal data of the orders. They are locked first and the blockers are checked
// after that, so neither a late payment nor a new return can slip in between.
async function anonymizeOrders(
  tx: Prisma.TransactionClient,
  orders: Prisma.OrderWhereInput,
  now: Date,
): Promise<{ email: string }[]> {
  const found = await tx.order.findMany({ where: orders, select: { id: true } });
  const ids = found.map(({ id }) => id);
  await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ANY(${ids}::text[]) ORDER BY "id" FOR UPDATE`;

  const blocker = await findOrderBlocker(tx, orders);
  if (blocker) throw new DeletionRefusedError(blocker);

  // Read again: an order may have joined an account while this one waited for the lock.
  const locked = await tx.order.findMany({
    where: { AND: [orders, { id: { in: ids } }] },
    orderBy: { number: "desc" },
    select: { id: true, wantsInvoice: true, userId: true, email: true },
  });
  for (const order of locked) await anonymizeOrder(tx, order, now);
  return locked;
}

async function isSubscribed(tx: Prisma.TransactionClient, pseudonym: string): Promise<boolean> {
  const last = await tx.consent.findFirst({
    where: { type: ConsentType.NEWSLETTER, emailHmac: pseudonym },
    orderBy: { createdAt: "desc" },
    select: { granted: true },
  });
  return last?.granted ?? false;
}

// The address is for the farewell e-mail; the photos go to removeInquiryPhotos() after the commit.
export type ErasedCustomer = { email: string; orders: number; photos: string[] };

// Who asked is not in here: the customer (deleteAccount) or the panel for them. Everything about
// the account goes, or nothing does.
export async function eraseAccount(
  tx: Prisma.TransactionClient,
  userId: string,
  now = new Date(),
): Promise<ErasedCustomer> {
  // Serialises with everything else that locks the user row (saved data, a second click).
  await tx.$queryRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, email: true, emailVerified: true, marketingConsent: true },
  });
  if (!user) throw new DeletionRefusedError("not_found");
  if (user.role === Role.ADMIN) throw new DeletionRefusedError("admin");
  const pseudonym = emailHmac(user.email);

  const records = recordsOfAccount(user);
  const orders = await anonymizeOrders(tx, records.orders, now);
  const photos = await eraseInquiries(tx, records.inquiries);
  await tx.newsletterSubscriber.deleteMany({ where: records.newsletter });

  // Consents stay as proof, attributable only through the e-mail pseudonym.
  await tx.consent.updateMany({
    where: { userId, emailHmac: null },
    data: { emailHmac: pseudonym },
  });
  await tx.consent.updateMany({ where: { userId }, data: { userId: null } });
  if (user.marketingConsent || (user.emailVerified && (await isSubscribed(tx, pseudonym)))) {
    await withdrawNewsletter(tx, pseudonym, "account-deleted");
  }
  await tx.discountRedemption.updateMany({ where: { userId }, data: { userId: null } });
  await tx.review.updateMany({ where: { userId }, data: { userId: null } });
  await tx.cart.deleteMany({ where: { userId } });
  // Unused links of the account: this deletion, a password reset.
  await tx.verification.deleteMany({ where: { value: userId } });
  // Sessions, sign-in methods, 2FA, known devices, addresses, pickup points and company
  // profiles go with the user (onDelete: Cascade).
  await tx.user.delete({ where: { id: userId } });
  return { email: user.email, orders: orders.length, photos };
}

// The same for a customer who never had an account, known from the orders.
export async function eraseGuest(
  tx: Prisma.TransactionClient,
  pseudonym: string,
  now = new Date(),
): Promise<ErasedCustomer> {
  const records = recordsOfGuest(pseudonym);
  const orders = await anonymizeOrders(tx, records.orders, now);
  const [newest] = orders;
  if (!newest) throw new DeletionRefusedError("not_found");
  if (await isSubscribed(tx, pseudonym)) {
    await withdrawNewsletter(tx, pseudonym, "customer-data-deleted");
  }
  await tx.newsletterSubscriber.deleteMany({ where: records.newsletter });
  const photos = await eraseInquiries(tx, records.inquiries);
  return { email: newest.email, orders: orders.length, photos };
}

const withdrawNewsletter = (tx: Prisma.TransactionClient, pseudonym: string, source: string) =>
  recordNewsletterConsent(tx, { granted: false, source, emailHmac: pseudonym });

export type DeletionResult =
  { ok: true; email: string } | { ok: false; error: "invalid_token" | DeletionBlocker };

// Deletes the account of the signed-in user who presents a valid token. Returns the address for
// the farewell e-mail.
export async function deleteAccount(
  userId: string,
  token: string,
  now = new Date(),
): Promise<DeletionResult> {
  if (!isDeletionToken(token)) return { ok: false, error: "invalid_token" };
  const identifier = tokenIdentifier(token);
  try {
    const { email, photos } = await db.$transaction(async (tx) => {
      // Before the token is read, so a second click finds it used.
      await tx.$queryRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;

      // The lookup matched the HMAC already; the constant-time comparison keeps a timing
      // difference in the index from mattering.
      const row = await tx.verification.findFirst({ where: { identifier, value: userId } });
      if (!row || !safeEqual(row.identifier, identifier) || row.expiresAt <= now) {
        throw new DeletionRefusedError("invalid_token");
      }
      // Checks the blockers again: an order may have been placed since the e-mail was sent. The
      // token goes with the account, and stays if the transaction fails.
      return eraseAccount(tx, userId, now);
    });
    await removeInquiryPhotos(photos);
    return { ok: true, email };
  } catch (error) {
    if (error instanceof DeletionRefusedError) {
      const { code } = error;
      return { ok: false, error: code === "not_found" ? "invalid_token" : code };
    }
    throw error;
  }
}
