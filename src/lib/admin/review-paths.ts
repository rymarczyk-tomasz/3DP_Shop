import { adminPaths } from "@/content/pl/admin";
import { reviewStatusSlugs } from "@/content/pl/admin-reviews";
import type { ReviewStatus } from "@/generated/prisma/enums";
import { firstValue, parsePage, type SearchParams } from "@/lib/search-params";

export type ReviewListFilter = { status?: ReviewStatus; page?: number };

const statusBySlug = new Map(
  Object.entries(reviewStatusSlugs).map(([status, slug]) => [slug, status as ReviewStatus]),
);

export function parseReviewListFilter({ status, strona }: SearchParams): {
  status?: ReviewStatus;
  page: number;
} {
  return { status: statusBySlug.get(String(firstValue(status))), page: parsePage(strona) };
}

export function reviewsHref({ status, page }: ReviewListFilter = {}): string {
  const params = new URLSearchParams();
  if (status) params.set("status", reviewStatusSlugs[status]);
  if (page && page > 1) params.set("strona", String(page));
  return params.size > 0 ? `${adminPaths.reviews}?${params}` : adminPaths.reviews;
}
