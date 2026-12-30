import { ProductStatus, NotificationKind, NotificationStatus } from "@/generated/prisma/enums";
import { db, type DbClient } from "@/lib/db";
import { deliveredAtFrom } from "@/lib/returns/eligibility";
import { orderWithdrawalPath } from "@/lib/reviews/links";
import { defaultAuthorName } from "@/lib/reviews/limits";
import { reviewableStatuses } from "@/lib/reviews/rules";
import { fetchReviewSettings, reviewsEnabled } from "@/lib/settings/reviews";
import { lockSettingsForReading } from "@/lib/settings/store-settings";
import {
  isReviewRejectionReason,
  type OrderReviewLinks,
  type ReviewFormData,
  type ReviewFormItem,
} from "@/lib/types/reviews";
import type { ReviewsData } from "@/lib/validation/reviews";

// The reviews of one order, for the customer who placed it. The caller has already authorised the
// order (session owner or guest token).

// A product that left the shop has no page to show a review on.
export async function publicProductIds(
  client: DbClient,
  items: readonly { productId: string | null }[],
): Promise<Set<string>> {
  const ids = items.flatMap(({ productId }) => productId ?? []);
  const products = await client.product.findMany({
    where: { id: { in: ids }, status: ProductStatus.ACTIVE, deletedAt: null },
    select: { id: true },
  });
  return new Set(products.map(({ id }) => id));
}

const reviewOrderSelect = {
  number: true,
  status: true,
  anonymizedAt: true,
  userId: true,
  customerName: true,
  items: { orderBy: { id: "asc" as const }, select: { productId: true, name: true } },
  events: { where: { type: "STATUS_DELIVERED" }, select: { type: true, createdAt: true } },
  reviews: {
    select: { productId: true, rating: true, body: true, status: true, rejectionReason: true },
  },
};

type ReviewOrder = NonNullable<Awaited<ReturnType<typeof readOrder>>>;

const readOrder = (client: DbClient, id: string) =>
  client.order.findUnique({ where: { id }, select: reviewOrderSelect });

function isReviewable(order: Pick<ReviewOrder, "status" | "anonymizedAt" | "events">): boolean {
  return (
    order.anonymizedAt === null &&
    reviewableStatuses.includes(order.status) &&
    deliveredAtFrom(order.events) !== null
  );
}

async function formItems(client: DbClient, order: ReviewOrder): Promise<ReviewFormItem[]> {
  // A product bought in two lines is still one product.
  const names = new Map(
    order.items.flatMap(({ productId, name }) => (productId ? [[productId, name] as const] : [])),
  );
  const shown = await publicProductIds(client, order.items);
  const written = new Map(order.reviews.map((review) => [review.productId, review]));
  return [...names].flatMap(([productId, name]): ReviewFormItem[] => {
    const review = written.get(productId);
    if (!review) return shown.has(productId) ? [{ productId, name, review: null }] : [];
    const { rating, body, status, rejectionReason } = review;
    return [
      {
        productId,
        name,
        review: {
          rating,
          body,
          status,
          rejectionReason: isReviewRejectionReason(rejectionReason) ? rejectionReason : null,
        },
      },
    ];
  });
}

// Null while there is nothing to write or to show: reviews are off, the order has not arrived.
export async function loadReviewForm(orderId: string): Promise<ReviewFormData | null> {
  if (!(await reviewsEnabled())) return null;
  const order = await readOrder(db, orderId);
  if (!order || !isReviewable(order)) return null;
  const items = await formItems(db, order);
  return items.length === 0
    ? null
    : { orderNumber: order.number, authorName: defaultAuthorName(order.customerName), items };
}

export type SaveReviewsResult =
  | { ok: true; count: number }
  | { ok: false; error: "reviews_closed" | "not_found" | "already_reviewed" };

// Saves what the customer wrote; it waits for the owner's decision. One review per product and
// order, and no changes afterwards: otherwise an accepted text could be swapped for another one.
export async function saveReviews(
  orderId: string,
  { authorName, reviews }: ReviewsData,
  now = new Date(),
): Promise<SaveReviewsResult> {
  return db.$transaction(async (tx) => {
    await lockSettingsForReading(tx);
    if (!(await reviewsEnabled(tx))) return { ok: false, error: "reviews_closed" };
    // Neither a second click nor the deletion of the customer's data gets in between.
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await readOrder(tx, orderId);
    if (!order || !isReviewable(order)) return { ok: false, error: "reviews_closed" };
    const open = new Map((await formItems(tx, order)).map((item) => [item.productId, item]));
    if (reviews.some(({ productId }) => !open.has(productId))) {
      return { ok: false, error: "not_found" };
    }
    const fresh = reviews.filter(({ productId }) => open.get(productId)?.review === null);
    if (fresh.length === 0) return { ok: false, error: "already_reviewed" };
    await tx.review.createMany({
      data: fresh.map(({ productId, rating, body }) => ({
        orderId,
        productId,
        userId: order.userId,
        authorName,
        rating,
        body,
        createdAt: now,
      })),
    });
    return { ok: true, count: fresh.length };
  });
}

// The links next to each order in the account and on the order page.
export async function loadReviewLinks(orderIds: string[]): Promise<Map<string, OrderReviewLinks>> {
  const [{ enabledSince }, orders] = await Promise.all([
    fetchReviewSettings(),
    db.order.findMany({
      where: { id: { in: orderIds } },
      select: {
        id: true,
        emailHmac: true,
        status: true,
        anonymizedAt: true,
        reviewEmailAgreedAt: true,
        items: { select: { productId: true } },
        events: reviewOrderSelect.events,
        reviews: { select: { productId: true } },
        notifications: {
          where: { kind: NotificationKind.REVIEW_REQUEST, status: NotificationStatus.SENT },
          select: { id: true },
        },
      },
    }),
  ]);
  const shown = enabledSince
    ? await publicProductIds(
        db,
        orders.flatMap(({ items }) => items),
      )
    : new Set<string>();

  const reviewLink = (order: (typeof orders)[number]): OrderReviewLinks["review"] => {
    if (!enabledSince || !isReviewable(order)) return null;
    const written = new Set(order.reviews.map(({ productId }) => productId));
    const waits = order.items.some(
      ({ productId }) => productId !== null && shown.has(productId) && !written.has(productId),
    );
    if (waits) return "write";
    return written.size > 0 ? "view" : null;
  };
  return new Map(
    orders.map((order) => [
      order.id,
      {
        review: reviewLink(order),
        withdrawalPath:
          order.reviewEmailAgreedAt && order.notifications.length === 0
            ? orderWithdrawalPath(order)
            : null,
      },
    ]),
  );
}
