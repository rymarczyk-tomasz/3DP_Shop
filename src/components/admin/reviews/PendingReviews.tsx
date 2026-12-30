import Link from "next/link";
import { DashboardCard } from "@/components/admin/DashboardCard";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminReviewsContent } from "@/content/pl/admin-reviews";
import { reviewsHref } from "@/lib/admin/review-paths";

const { dashboard: content } = adminReviewsContent;

// The dashboard tile, only when something waits.
export function PendingReviews({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <DashboardCard heading={content.heading}>
      <Link
        href={reviewsHref({ status: "PENDING" })}
        className={compactLinkStyles("mt-3 font-semibold")}
      >
        {content.waiting(count)}
      </Link>
    </DashboardCard>
  );
}
