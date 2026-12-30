import { ReviewStatus } from "@/generated/prisma/enums";
import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { checkSettingsVersion } from "@/lib/admin/settings-version";
import { db } from "@/lib/db";
import { fetchReviewSettings, reviewsKey, type ReviewSettings } from "@/lib/settings/reviews";
import {
  lockSettingsForChange,
  settingsVersion,
  writeSetting,
} from "@/lib/settings/store-settings";
import type { AdminReviewList, ReviewActionRefusal } from "@/lib/types/admin-reviews";
import type { AdminReviewsForm } from "@/lib/types/admin-settings";
import { isReviewRejectionReason, type ReviewRejectionReason } from "@/lib/types/reviews";
import type { ReviewsFormData } from "@/lib/validation/reviews-form";

export const adminReviewsPageSize = 20;

export const countPendingReviews = (): Promise<number> =>
  db.review.count({ where: { status: ReviewStatus.PENDING } });

// One page of a tab, or of all reviews: those that wait come first, the longest waiting at the top;
// the rest follows from the newest. A page past the end shows the last one.
export async function listAdminReviews({
  status,
  page,
}: {
  status?: ReviewStatus;
  page: number;
}): Promise<AdminReviewList> {
  const groups = await db.review.groupBy({ by: ["status"], _count: { _all: true } });
  const countOf = (wanted: ReviewStatus) =>
    groups.find((group) => group.status === wanted)?._count._all ?? 0;
  const counts = {
    PENDING: countOf("PENDING"),
    APPROVED: countOf("APPROVED"),
    REJECTED: countOf("REJECTED"),
  };
  const total = status ? counts[status] : counts.PENDING + counts.APPROVED + counts.REJECTED;
  const totalPages = Math.max(Math.ceil(total / adminReviewsPageSize), 1);
  const current = Math.min(page, totalPages);
  const skip = (current - 1) * adminReviewsPageSize;

  const select = {
    id: true,
    productId: true,
    authorName: true,
    rating: true,
    body: true,
    status: true,
    rejectionReason: true,
    createdAt: true,
    moderatedAt: true,
    product: { select: { name: true } },
    order: { select: { number: true } },
  } as const;
  const waiting =
    status === undefined || status === ReviewStatus.PENDING
      ? await db.review.findMany({
          where: { status: ReviewStatus.PENDING },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          skip,
          take: adminReviewsPageSize,
          select,
        })
      : [];
  const room = adminReviewsPageSize - waiting.length;
  const decided =
    status === ReviewStatus.PENDING || room === 0
      ? []
      : await db.review.findMany({
          where: { status: status ?? { not: ReviewStatus.PENDING } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: status ? skip : Math.max(skip - counts.PENDING, 0),
          take: room,
          select,
        });
  return {
    reviews: [...waiting, ...decided].map(({ product, order, rejectionReason, ...review }) => ({
      ...review,
      productName: product.name,
      orderNumber: order.number,
      rejectionReason: isReviewRejectionReason(rejectionReason) ? rejectionReason : null,
    })),
    page: current,
    totalPages,
    counts,
  };
}

type Decision = {
  reviewId: string;
  seenStatus: ReviewStatus;
  seenModeratedAt: Date | null;
  // Null publishes it. Taking down a published review is a rejection too.
  reason: ReviewRejectionReason | null;
};

const refuse = (code: ReviewActionRefusal): never => {
  throw new AdminActionError(code);
};

// Returns whether the shop looks different now.
export async function decideReview(
  { reviewId, seenStatus, seenModeratedAt, reason }: Decision,
  actor: AuditActor,
  now = new Date(),
): Promise<{ changed: boolean }> {
  const status = reason === null ? ReviewStatus.APPROVED : ReviewStatus.REJECTED;
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Review" WHERE "id" = ${reviewId} FOR UPDATE`;
    const review = await tx.review.findUnique({
      where: { id: reviewId },
      select: { status: true, rejectionReason: true, moderatedAt: true, publishedAt: true },
    });
    if (!review) return refuse("not_found");
    const isSeen =
      review.status === seenStatus && review.moderatedAt?.getTime() === seenModeratedAt?.getTime();
    if (!isSeen || review.status === status) return refuse("review_changed");
    await tx.review.update({
      where: { id: reviewId },
      data: {
        status,
        rejectionReason: reason,
        moderatedAt: now,
        publishedAt: review.publishedAt ?? (reason === null ? now : null),
      },
    });
    // Neither the text, the name nor the rating of the customer.
    await recordAudit(tx, actor, {
      action: reason === null ? "review.publish" : "review.reject",
      entityType: "Review",
      entityId: reviewId,
      before: { status: review.status, reason: review.rejectionReason },
      after: { status, reason },
    });
    return {
      changed: status === ReviewStatus.APPROVED || review.status === ReviewStatus.APPROVED,
    };
  });
}

const formValues = ({ enabledSince, collectConsent }: ReviewSettings) => ({
  enabled: enabledSince !== null,
  collectConsent,
});

// Reading and saving /admin/ustawienia/opinie.
export async function getReviewsForm(): Promise<AdminReviewsForm> {
  const values = formValues(await fetchReviewSettings());
  return { version: settingsVersion(values), values };
}

export function saveReviewsSettings(
  version: string,
  { enabled, collectConsent }: ReviewsFormData,
  actor: AuditActor,
  now = new Date(),
): Promise<{ version: string }> {
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const saved = await fetchReviewSettings(tx);
    const before = formValues(saved);
    checkSettingsVersion(before, version);
    // Kept while reviews stay on; a new switch-on starts anew and asks nobody about the time before.
    const enabledSince = enabled ? (saved.enabledSince ?? now) : null;
    await writeSetting(tx, reviewsKey, {
      enabledSince: enabledSince?.toISOString() ?? null,
      collectConsent,
    });
    const after = { enabled, collectConsent };
    await recordAudit(tx, actor, {
      action: "reviews_settings.update",
      entityType: "StoreSetting",
      entityId: reviewsKey,
      before,
      after,
    });
    return { version: settingsVersion(after) };
  });
}
