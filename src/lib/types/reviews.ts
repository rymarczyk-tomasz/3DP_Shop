import type { ReviewStatus } from "@/generated/prisma/enums";
import type { OrderAccessError } from "@/lib/types/orders";

// Why a review is not shown. Codes and no free text, so nobody writes personal data into them and
// a low rating is not among the choices.
export const reviewRejectionReasons = [
  "profanity",
  "spam",
  "personal_data",
  "off_topic",
  "unlawful",
  "customer_request",
] as const;

export type ReviewRejectionReason = (typeof reviewRejectionReasons)[number];

export const isReviewRejectionReason = (value: string | null): value is ReviewRejectionReason =>
  (reviewRejectionReasons as readonly (string | null)[]).includes(value);

// What the customer already wrote about one product of the order.
export type WrittenReview = {
  rating: number;
  body: string | null;
  status: ReviewStatus;
  rejectionReason: ReviewRejectionReason | null;
};

export type ReviewFormItem = { productId: string; name: string; review: WrittenReview | null };

export type ReviewFormData = {
  orderNumber: number;
  authorName: string;
  items: ReviewFormItem[];
};

// The links next to an order.
export type OrderReviewLinks = {
  // "write": a product still waits for a review. "view": all of them have one.
  review: "write" | "view" | null;
  // Where the customer takes back the wish for the e-mail; null once it has gone out.
  withdrawalPath: string | null;
};

export type ReviewActionError =
  OrderAccessError | "reviews_closed" | "already_reviewed" | "server_error";

export type ReviewActionResult =
  { ok: true; count: number } | { ok: false; error: ReviewActionError };

export type ReviewWithdrawalError = "invalid_token" | "rate_limited" | "server_error";
export type ReviewWithdrawalResult = { ok: true } | { ok: false; error: ReviewWithdrawalError };

export type PublishedReview = {
  id: string;
  // Empty once the customer's data was deleted.
  authorName: string;
  rating: number;
  body: string | null;
  // ISO: the page cache keeps no dates.
  createdAt: string;
  publishedAt: string;
};

// The approved reviews of one product; never without a single one.
export type ProductReviews = {
  // Rounded to one decimal place.
  average: number;
  count: number;
  // The newest ones.
  reviews: PublishedReview[];
};
