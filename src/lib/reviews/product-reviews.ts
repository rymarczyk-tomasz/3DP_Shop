import { ReviewStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { reviewsEnabled } from "@/lib/settings/reviews";
import type { ProductReviews } from "@/lib/types/reviews";

// More than anybody reads, and the page stays light.
export const maxListedReviews = 50;

// Null while reviews are off and for a product without an approved one, so neither the page nor its
// structured data ever shows an empty rating. Read through src/lib/catalog/cached.ts.
export async function fetchProductReviews(productId: string): Promise<ProductReviews | null> {
  if (!(await reviewsEnabled())) return null;
  const where = { productId, status: ReviewStatus.APPROVED };
  const [total, reviews] = await Promise.all([
    db.review.aggregate({ where, _avg: { rating: true }, _count: true }),
    db.review.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: maxListedReviews,
      select: {
        id: true,
        authorName: true,
        rating: true,
        body: true,
        createdAt: true,
        publishedAt: true,
      },
    }),
  ]);
  const average = total._avg.rating;
  return average === null || reviews.length === 0
    ? null
    : {
        average: Math.round(average * 10) / 10,
        count: total._count,
        reviews: reviews.map((review) => ({
          ...review,
          createdAt: review.createdAt.toISOString(),
          publishedAt: (review.publishedAt ?? review.createdAt).toISOString(),
        })),
      };
}
