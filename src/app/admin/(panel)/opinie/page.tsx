import type { Metadata } from "next";
import { FilterTabs, ListCard, Pagination } from "@/components/admin/ListNavigation";
import { ReviewItem } from "@/components/admin/reviews/ReviewItem";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { TextLink } from "@/components/ui/TextLink";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminReviewsContent as content } from "@/content/pl/admin-reviews";
import { ReviewStatus } from "@/generated/prisma/enums";
import { parseReviewListFilter, reviewsHref } from "@/lib/admin/review-paths";
import { listAdminReviews } from "@/lib/admin/reviews";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";
import { reviewsEnabled } from "@/lib/settings/reviews";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminReviewsPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminReviewsPage({ searchParams }: AdminReviewsPageProps) {
  const filter = parseReviewListFilter(await searchParams);
  await requireAdmin(reviewsHref(filter));
  const [{ reviews, page, totalPages, counts }, enabled] = await Promise.all([
    listAdminReviews(filter),
    reviewsEnabled(),
  ]);
  const { status } = filter;
  const statuses = Object.values(ReviewStatus);

  return (
    <div className="flex flex-col gap-5">
      <PageHeading size="panel">{content.title}</PageHeading>
      {!enabled && (
        <FormAlert tone="info">
          {content.off} <TextLink href={adminPaths.reviewsSettings}>{content.offLink}</TextLink>
        </FormAlert>
      )}
      <p className="max-w-prose text-muted">{content.rule}</p>
      <FilterTabs
        label={content.tabs.label}
        tabs={[
          {
            label: content.tabs.all,
            count: statuses.reduce((sum, value) => sum + counts[value], 0),
            href: reviewsHref(),
            active: status === undefined,
          },
          ...statuses.map((value) => ({
            label: content.tabs[value],
            count: counts[value],
            href: reviewsHref({ status: value }),
            active: value === status,
          })),
        ]}
      />
      <ListCard>
        {reviews.length === 0 ? (
          <p className="text-muted">{content.list.empty}</p>
        ) : (
          <ul aria-label={content.list.label} className="space-y-4">
            {reviews.map((review) => (
              <ReviewItem key={review.id} review={review} />
            ))}
          </ul>
        )}
        <Pagination
          label={content.pagination}
          page={page}
          totalPages={totalPages}
          hrefOf={(target) => reviewsHref({ status, page: target })}
        />
      </ListCard>
    </div>
  );
}
