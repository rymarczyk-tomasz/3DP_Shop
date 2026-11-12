import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { ConsentType, OrderStatus, ReturnStatus, Role } from "@/generated/prisma/enums";
import { emailHmac, purposeHmac, safeEqual } from "@/lib/crypto";
import { db } from "@/lib/db";
import { legalDocumentVersions } from "@/lib/legal/versions";
import { anonymizeOrder } from "@/lib/orders/anonymize";

// Account deletion (stage 8b-2), entirely the shop's own flow: Better Auth's /delete-user stays
// disabled, because it deletes the user outside our transaction. Here the token check, the
// blockers, the anonymisation and the deletion of the user row are one transaction: either the
// account is gone with everything settled, or nothing changed.

export const deletionTokenLifetimeMs = 60 * 60 * 1000;

const identifierPrefix = "delete-account:";

// Stored instead of the token. Its own HMAC purpose, so the value matches nothing else
// (not emailHmac, not a session or order token).
function tokenIdentifier(token: string): string {
  return `${identifierPrefix}${purposeHmac("delete-account-token", token)}`;
}

export function isDeletionToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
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

// Why the account cannot be deleted right now, or null.
export async function findDeletionBlocker(
  client: Prisma.TransactionClient,
  userId: string,
): Promise<DeletionBlocker | null> {
  const user = await client.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (user?.role === Role.ADMIN) return "admin";
  const activeOrders = await client.order.count({
    where: { userId, status: { in: activeOrderStatuses } },
  });
  if (activeOrders > 0) return "active_orders";
  const openReturns = await client.returnRequest.count({
    where: { order: { userId }, status: { in: openReturnStatuses } },
  });
  return openReturns > 0 ? "open_returns" : null;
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

export type DeletionResult =
  { ok: true; email: string } | { ok: false; error: "invalid_token" | DeletionBlocker };

class Abort extends Error {
  constructor(readonly code: "invalid_token" | DeletionBlocker) {
    super(code);
  }
}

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
    const email = await db.$transaction(async (tx) => {
      // Serialises with everything else that locks the user row (saved data, a second click).
      await tx.$queryRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;

      // The lookup matched the HMAC already; the constant-time comparison keeps a timing
      // difference in the index from mattering.
      const row = await tx.verification.findFirst({ where: { identifier, value: userId } });
      if (!row || !safeEqual(row.identifier, identifier) || row.expiresAt <= now) {
        throw new Abort("invalid_token");
      }
      // One use: gone with the transaction, back if the transaction fails.
      await tx.verification.deleteMany({
        where: { value: userId, identifier: { startsWith: identifierPrefix } },
      });

      // Checked again: an order may have been placed since the e-mail was sent.
      const blocker = await findDeletionBlocker(tx, userId);
      if (blocker) throw new Abort(blocker);

      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { email: true, marketingConsent: true },
      });
      const pseudonym = emailHmac(user.email);

      const orders = await tx.order.findMany({
        where: { userId },
        select: { id: true, wantsInvoice: true, userId: true },
      });
      for (const order of orders) {
        await anonymizeOrder(tx, order, now);
      }

      // Consents stay as proof, attributable only through the e-mail pseudonym.
      await tx.consent.updateMany({
        where: { userId, emailHmac: null },
        data: { emailHmac: pseudonym },
      });
      await tx.consent.updateMany({ where: { userId }, data: { userId: null } });
      if (user.marketingConsent) {
        await tx.consent.create({
          data: {
            type: ConsentType.NEWSLETTER,
            granted: false,
            documentVersion: legalDocumentVersions.newsletter,
            source: "account-deleted",
            emailHmac: pseudonym,
          },
        });
      }
      await tx.discountRedemption.updateMany({ where: { userId }, data: { userId: null } });
      await tx.review.updateMany({ where: { userId }, data: { userId: null } });
      await tx.cart.deleteMany({ where: { userId } });
      // Sessions, sign-in methods, 2FA, known devices, addresses, pickup points and company
      // profiles go with the user (onDelete: Cascade).
      await tx.user.delete({ where: { id: userId } });
      return user.email;
    });
    return { ok: true, email };
  } catch (error) {
    if (error instanceof Abort) return { ok: false, error: error.code };
    throw error;
  }
}
