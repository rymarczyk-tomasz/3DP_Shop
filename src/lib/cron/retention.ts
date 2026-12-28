import { Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { removeUnusedMedia } from "@/lib/media/media-files";

const day = 24 * 60 * 60 * 1000;

export type RetentionResult = {
  carts: number;
  rateLimits: number;
  verifications: number;
  unverifiedUsers: number;
  customRequests: number;
  orderAccessTokens: number;
  sessions: number;
  knownDevices: number;
  auditLogs: number;
  mediaFiles: number;
};

// docs/SECURITY.md, section 1. Every step is a plain delete or update by date, so running the
// job twice changes nothing more.
export async function runRetention(now = new Date()): Promise<RetentionResult> {
  const thirtyDaysAgo = new Date(now.getTime() - 30 * day);
  const twelveMonthsAgo = new Date(now);
  twelveMonthsAgo.setUTCMonth(twelveMonthsAgo.getUTCMonth() - 12);

  // Guest carts only. An account cart has no expiry and stays with the account.
  const carts = await db.cart.deleteMany({ where: { expiresAt: { lt: now } } });
  const rateLimits = await db.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  const verifications = await db.verification.deleteMany({ where: { expiresAt: { lt: now } } });
  // Never confirmed and never used: no orders, no addresses. Sessions and accounts cascade.
  const unverifiedUsers = await db.user.deleteMany({
    where: {
      emailVerified: false,
      role: Role.CUSTOMER,
      createdAt: { lt: thirtyDaysAgo },
      orders: { none: {} },
      addresses: { none: {} },
    },
  });
  // TODO(owner): stage 12 links a request to the order it led to and keeps those.
  const customRequests = await db.customRequest.deleteMany({
    where: { createdAt: { lt: twelveMonthsAgo } },
  });
  // The link in e-mails stops working at expiry anyway; the encrypted token goes with it.
  const orderAccessTokens = await db.order.updateMany({
    where: { accessTokenExpiresAt: { lt: now }, accessTokenEncrypted: { not: null } },
    data: { accessTokenEncrypted: null },
  });

  // Expired sign-ins, and devices not seen for 180 days (docs/SECURITY.md, section 1).
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: now } } });
  const knownDevices = await db.knownDevice.deleteMany({
    where: { lastSeenAt: { lt: new Date(now.getTime() - 180 * day) } },
  });

  // The admin audit log holds the admin's IP address, so it is kept for 12 months only.
  const auditLogs = await db.auditLog.deleteMany({
    where: { createdAt: { lt: twelveMonthsAgo } },
  });

  // Uploads whose form was never saved, and photos taken off a product.
  const mediaFiles = await removeUnusedMedia(now);

  return {
    carts: carts.count,
    rateLimits: rateLimits.count,
    verifications: verifications.count,
    unverifiedUsers: unverifiedUsers.count,
    customRequests: customRequests.count,
    orderAccessTokens: orderAccessTokens.count,
    sessions: sessions.count,
    knownDevices: knownDevices.count,
    auditLogs: auditLogs.count,
    mediaFiles,
  };
}
