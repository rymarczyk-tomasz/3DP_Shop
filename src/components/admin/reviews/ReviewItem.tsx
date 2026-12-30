import Link from "next/link";
import { ReviewStatusBadge } from "@/components/reviews/ReviewStatusBadge";
import { Stars } from "@/components/ui/Stars";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminReviewsContent } from "@/content/pl/admin-reviews";
import { reviewsContent } from "@/content/pl/reviews";
import { orderHref } from "@/lib/admin/order-paths";
import { productEditPath } from "@/lib/admin/product-paths";
import { formatDatePL } from "@/lib/dates";
import type { AdminReviewRow } from "@/lib/types/admin-reviews";
import { ReviewActions } from "./ReviewActions";

const { list: content } = adminReviewsContent;
const { stars, rejectionReason, rejectionReasons } = reviewsContent;

// One review in full: the owner decides about it without opening another page.
export function ReviewItem({ review }: { review: AdminReviewRow }) {
  const { productId, productName, orderNumber, authorName, rating, body, status } = review;
  return (
    <li className="space-y-3 rounded-option bg-admin-bg p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="min-w-0">
          <Link
            href={productEditPath(productId)}
            className={compactLinkStyles("font-semibold wrap-anywhere")}
          >
            {productName}
          </Link>
        </h2>
        <ReviewStatusBadge status={status} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Stars rating={rating} label={stars(rating)} />
        <span className="font-semibold wrap-anywhere">{authorName || content.anonymous}</span>
        <span className="text-sm text-muted">{formatDatePL(review.createdAt)}</span>
        <Link href={orderHref(orderNumber)} className={compactLinkStyles("text-sm")}>
          {content.order(orderNumber)}
        </Link>
      </div>
      {body ? (
        <p className="wrap-anywhere whitespace-pre-line">{body}</p>
      ) : (
        <p className="text-muted">{content.noBody}</p>
      )}
      {review.rejectionReason && (
        <p className="text-sm text-muted">
          {rejectionReason(rejectionReasons[review.rejectionReason])}
        </p>
      )}
      <ReviewActions review={review} />
    </li>
  );
}
