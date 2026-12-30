import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/Heading";
import { Stars } from "@/components/ui/Stars";
import { reviewsContent } from "@/content/pl/reviews";
import { formatDatePL } from "@/lib/dates";
import type { ProductReviews, PublishedReview } from "@/lib/types/reviews";

const { product: content, stars } = reviewsContent;

export const reviewsAnchor = "opinie";
const shownAtFirst = 5;

function ReviewItem({ review }: { review: PublishedReview }) {
  const { authorName, rating, body, createdAt } = review;
  return (
    <li className="space-y-2 rounded-card bg-surface p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars rating={rating} label={stars(rating)} />
        <span className="font-semibold wrap-anywhere">{authorName || content.anonymous}</span>
        <time dateTime={createdAt} className="text-sm text-muted">
          {formatDatePL(new Date(createdAt))}
        </time>
      </div>
      {body && <p className="wrap-anywhere whitespace-pre-line">{body}</p>}
    </li>
  );
}

const ReviewList = ({ reviews }: { reviews: readonly PublishedReview[] }) => (
  <ul className="space-y-3">
    {reviews.map((review) => (
      <ReviewItem key={review.id} review={review} />
    ))}
  </ul>
);

// Rendered on the server, all of it: <details> opens the older ones without JavaScript.
export function ProductReviewsSection({ average, count, reviews }: ProductReviews) {
  const first = reviews.slice(0, shownAtFirst);
  const older = reviews.slice(shownAtFirst);
  return (
    <section id={reviewsAnchor} className="mt-12 scroll-mt-24">
      <SectionHeading size="page" className="mb-4">
        {content.heading}
      </SectionHeading>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="space-y-3">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span aria-hidden className="font-display text-5xl">
              {content.average(average)}
            </span>
            <Stars rating={average} label={content.averageLabel(average, count)} />
            <span aria-hidden className="text-muted">
              {content.count(count)}
            </span>
          </p>
          <p className="text-sm text-muted">{content.verified}</p>
        </Card>
        <div className="space-y-3 lg:col-span-2">
          <ReviewList reviews={first} />
          {older.length > 0 && (
            <details className="space-y-3">
              <summary className="inline-flex min-h-tap cursor-pointer items-center font-semibold text-accent-text">
                {content.more(older.length)}
              </summary>
              <ReviewList reviews={older} />
            </details>
          )}
          {count > reviews.length && (
            <p className="text-sm text-muted">{content.newestOnly(reviews.length)}</p>
          )}
        </div>
      </div>
    </section>
  );
}
