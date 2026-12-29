import { adminPaths } from "@/content/pl/admin";
import { inquiryStatusSlugs } from "@/content/pl/admin-inquiries";
import type { RequestStatus } from "@/generated/prisma/enums";
import { firstValue, parsePage, type SearchParams } from "@/lib/search-params";

export type InquiryListFilter = { status?: RequestStatus; page?: number };

const statusBySlug = new Map(
  Object.entries(inquiryStatusSlugs).map(([status, slug]) => [slug, status as RequestStatus]),
);

export function parseInquiryListFilter({ status, strona }: SearchParams): {
  status?: RequestStatus;
  page: number;
} {
  return { status: statusBySlug.get(String(firstValue(status))), page: parsePage(strona) };
}

function query({ status, page }: InquiryListFilter): string {
  const params = new URLSearchParams();
  if (status) params.set("status", inquiryStatusSlugs[status]);
  if (page && page > 1) params.set("strona", String(page));
  return params.size > 0 ? `?${params}` : "";
}

export const inquiriesHref = (filter: InquiryListFilter = {}) =>
  `${adminPaths.requests}${query(filter)}`;

// Keeps the tab and the page for the way back to the list.
export const inquiryHref = (number: number, filter: InquiryListFilter = {}) =>
  `${adminPaths.requests}/${number}${query(filter)}`;

export const inquiryPhotoHref = (id: string) =>
  `/api/admin/inquiries/photos/${encodeURIComponent(id)}`;
