import type { Metadata } from "next";
import { InquiriesTable } from "@/components/admin/inquiries/InquiriesTable";
import { FilterTabs, ListCard, Pagination } from "@/components/admin/ListNavigation";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent } from "@/content/pl/admin";
import {
  adminInquiriesContent as content,
  inquiryStatusLabels,
} from "@/content/pl/admin-inquiries";
import { RequestStatus } from "@/generated/prisma/enums";
import { listAdminInquiries } from "@/lib/admin/inquiries";
import { inquiriesHref, parseInquiryListFilter } from "@/lib/admin/inquiry-paths";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminInquiriesPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminInquiriesPage({ searchParams }: AdminInquiriesPageProps) {
  const filter = parseInquiryListFilter(await searchParams);
  await requireAdmin(inquiriesHref(filter));
  const { inquiries, page, totalPages, counts } = await listAdminInquiries(filter);
  const { status } = filter;
  const statuses = Object.values(RequestStatus);

  return (
    <div className="flex flex-col gap-5">
      <PageHeading size="panel">{content.title}</PageHeading>
      <FilterTabs
        label={content.tabs.label}
        tabs={[
          {
            label: content.tabs.all,
            count: statuses.reduce((sum, value) => sum + counts[value], 0),
            href: inquiriesHref(),
            active: status === undefined,
          },
          ...statuses.map((value) => ({
            label: inquiryStatusLabels[value],
            count: counts[value],
            href: inquiriesHref({ status: value }),
            active: value === status,
          })),
        ]}
      />
      <ListCard>
        {inquiries.length === 0 ? (
          <p className="text-muted">{content.list.empty}</p>
        ) : (
          <InquiriesTable inquiries={inquiries} filter={{ status, page }} />
        )}
        <Pagination
          label={content.pagination}
          page={page}
          totalPages={totalPages}
          hrefOf={(target) => inquiriesHref({ status, page: target })}
        />
      </ListCard>
    </div>
  );
}
