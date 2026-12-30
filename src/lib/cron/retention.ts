import { ReviewStatus, Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { removeLeftInquiryPhotos } from "@/lib/inquiries/photos";
import { removeUnusedMedia } from "@/lib/media/media-files";
import { eraseReviews } from "@/lib/reviews/erase";
import { oldestRequest } from "@/lib/newsletter/subscription";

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
  inquiryPhotos: number;
  newsletterRequests: number;
  reviews: number;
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
  // One that led to an order stays as long as the data of its customer. The photos go below.
  const customRequests = await db.customRequest.deleteMany({
    where: {
      createdAt: { lt: twelveMonthsAgo },
      OR: [{ orderId: null }, { order: { is: { anonymizedAt: { not: null } } } }],
    },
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

  // Guests who never confirmed the address, so their link no longer works.
  const newsletterRequests = await db.newsletterSubscriber.deleteMany({
    where: { confirmedAt: null, requestedAt: { lte: oldestRequest(now) } },
  });

  // Reviews the shop decided not to show. The second step finds something only when an order lost
  // its personal data in an earlier version of the shop, which left its reviews alone.
  const rejectedReviews = await db.review.deleteMany({
    where: { status: ReviewStatus.REJECTED, moderatedAt: { lt: twelveMonthsAgo } },
  });
  const erasedReviews = await db.$transaction((tx) =>
    eraseReviews(tx, { anonymizedAt: { not: null } }),
  );

  // Uploads whose form was never saved, and photos taken off a product.
  const mediaFiles = await removeUnusedMedia(now);
  const inquiryPhotos = await removeLeftInquiryPhotos(now);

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
    inquiryPhotos,
    newsletterRequests: newsletterRequests.count,
    reviews: rejectedReviews.count + erasedReviews.deleted + erasedReviews.anonymized,
  };
}
