import { reviewsContent } from "@/content/pl/reviews";
import { NotificationKind, NotificationStatus, OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { renderEmail } from "@/lib/email/render";
import { ReviewRequestEmail } from "@/lib/email/review-request-email";
import { orderNotificationKey } from "@/lib/notifications/keys";
import { describeDeliveryError, staleSendingMs } from "@/lib/notifications/orders";
import { maxNotificationAttempts } from "@/lib/notifications/retry";
import { readOrderAccessToken } from "@/lib/orders/access-token";
import { orderReviewPath } from "@/lib/orders/order-path";
import { deliveredAtFrom } from "@/lib/returns/eligibility";
import { publicProductIds } from "@/lib/reviews/order-reviews";
import { mailboxWithdrawalPath } from "@/lib/reviews/links";
import {
  deliveredForRequest,
  isRequestDue,
  keptProductIds,
  openReturnStatuses,
} from "@/lib/reviews/rules";
import { absoluteUrl } from "@/lib/seo/site";
import { fetchReviewSettings } from "@/lib/settings/reviews";

// The request-reviews job (docs/ARCHITECTURE.md, section 9): one e-mail per order, a week after the
// delivery. Its Notification row stays WAITING until the e-mail is out, so the common retry job,
// which knows none of the conditions below, never sends it.

const kind = NotificationKind.REVIEW_REQUEST;
const batchSize = 50;

type DueRequest = {
  orderId: string;
  to: string;
  number: number;
  products: string[];
  reviewUrl: string;
  withdrawalUrl: string;
};

// The orders whose customer is to be asked now, or the one given while that is still true.
async function findDueRequests(now: Date, orderId?: string): Promise<DueRequest[]> {
  const { enabledSince } = await fetchReviewSettings();
  if (!enabledSince) return [];
  const { from, to } = deliveredForRequest(now);
  const orders = await db.order.findMany({
    where: {
      id: orderId,
      status: OrderStatus.DELIVERED,
      reviewEmailAgreedAt: { not: null },
      anonymizedAt: null,
      accessTokenExpiresAt: { gt: now },
      events: { some: { type: "STATUS_DELIVERED", createdAt: { gte: from, lte: to } } },
      returns: { none: { status: { in: openReturnStatuses } } },
      notifications: {
        none: {
          kind,
          OR: [
            { status: NotificationStatus.SENT },
            // The one being sent right now has used its last attempt already.
            ...(orderId ? [] : [{ attempts: { gte: maxNotificationAttempts } }]),
          ],
        },
      },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      number: true,
      email: true,
      emailHmac: true,
      accessTokenEncrypted: true,
      accessTokenExpiresAt: true,
      items: {
        orderBy: { id: "asc" },
        select: { id: true, productId: true, name: true, quantity: true },
      },
      events: { where: { type: "STATUS_DELIVERED" }, select: { type: true, createdAt: true } },
      returns: { select: { status: true, items: true } },
      refunds: { select: { status: true, items: true } },
      reviews: { select: { productId: true } },
    },
  });

  const shown = await publicProductIds(
    db,
    orders.flatMap(({ items }) => items),
  );
  return orders.flatMap((order) => {
    const deliveredAt = deliveredAtFrom(order.events);
    if (!deliveredAt || !isRequestDue(deliveredAt, enabledSince, now)) return [];
    const reviewed = new Set(order.reviews.map(({ productId }) => productId));
    const products = keptProductIds(order.items, order.returns, order.refunds)
      .filter((productId) => shown.has(productId) && !reviewed.has(productId))
      .map((productId) => order.items.find((item) => item.productId === productId)?.name ?? "");
    const token = readOrderAccessToken(order, now);
    if (products.length === 0 || !token) return [];
    return [
      {
        orderId: order.id,
        to: order.email,
        number: order.number,
        products,
        reviewUrl: absoluteUrl(orderReviewPath(token)),
        withdrawalUrl: absoluteUrl(mailboxWithdrawalPath(order.emailHmac)),
      },
    ];
  });
}

const isWaiting = { status: NotificationStatus.WAITING };

async function sendRequest(
  { orderId }: DueRequest,
  now: Date,
): Promise<"sent" | "skipped" | "failed"> {
  const dedupeKey = orderNotificationKey(kind, orderId);
  await db.notification.createMany({
    data: [{ dedupeKey, orderId, kind, ...isWaiting }],
    skipDuplicates: true,
  });
  // One conditional update claims the row, so two runs at once never send two copies. A sender that
  // stopped halfway leaves its row, which may be claimed again after a while.
  const { count } = await db.notification.updateMany({
    where: {
      dedupeKey,
      ...isWaiting,
      attempts: { lt: maxNotificationAttempts },
      OR: [{ attempts: 0 }, { updatedAt: { lt: new Date(now.getTime() - staleSendingMs) } }],
    },
    data: { attempts: { increment: 1 } },
  });
  if (count === 0) return "skipped";

  try {
    // Asked again: the customer may have withdrawn, written the reviews or reported a return since
    // the list was made.
    const [request] = await findDueRequests(now, orderId);
    if (!request) {
      await db.notification.update({ where: { dedupeKey }, data: { attempts: { decrement: 1 } } });
      return "skipped";
    }
    const { to, ...data } = request;
    const message = await renderEmail(<ReviewRequestEmail {...data} />);
    await mailer.send({ to, subject: reviewsContent.email.subject(data.number), ...message });
  } catch (error) {
    // Never the message of an SMTP error, which can quote the address.
    const reason = describeDeliveryError(error);
    await db.notification.update({ where: { dedupeKey }, data: { lastError: reason } });
    console.error(`[notify] ${kind} failed for order ${orderId}: ${reason}`);
    return "failed";
  }
  await db.notification.update({
    where: { dedupeKey },
    data: { status: NotificationStatus.SENT, sentAt: new Date(), lastError: null },
  });
  return "sent";
}

export async function requestReviews(now = new Date()): Promise<{ sent: number; failed: number }> {
  const totals = { sent: 0, failed: 0, skipped: 0 };
  for (const request of (await findDueRequests(now)).slice(0, batchSize)) {
    totals[await sendRequest(request, now)] += 1;
  }
  return { sent: totals.sent, failed: totals.failed };
}
