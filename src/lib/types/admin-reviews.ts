import type { ReviewStatus } from "@/generated/prisma/enums";
import type { ReviewRejectionReason } from "@/lib/types/reviews";

export type AdminReviewRow = {
  id: string;
  productId: string;
  productName: string;
  orderNumber: number;
  // Empty once the customer's data was deleted.
  authorName: string;
  rating: number;
  body: string | null;
  status: ReviewStatus;
  rejectionReason: ReviewRejectionReason | null;
  createdAt: Date;
  // The last decision; null before the first one.
  moderatedAt: Date | null;
};

export type AdminReviewList = {
  reviews: AdminReviewRow[];
  page: number;
  totalPages: number;
  counts: Record<ReviewStatus, number>;
};

// "review_changed": someone decided about it since the page was opened.
export const reviewActionRefusals = ["not_found", "review_changed"] as const;

export type ReviewActionRefusal = (typeof reviewActionRefusals)[number];
