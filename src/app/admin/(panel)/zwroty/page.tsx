import type { Metadata } from "next";
import { PageHeading } from "@/components/admin/Details";
import { FilterTabs, Pagination } from "@/components/admin/ListNavigation";
import { ReturnsTable } from "@/components/admin/returns/ReturnsTable";
import { adminContent } from "@/content/pl/admin";
import { adminReturnsContent as content } from "@/content/pl/admin-returns";
import type { SearchParams } from "@/lib/admin/order-paths";
import { parseReturnListFilter, returnsHref } from "@/lib/admin/return-paths";
import { listAdminReturns } from "@/lib/admin/returns";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminReturnsPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminReturnsPage({ searchParams }: AdminReturnsPageProps) {
  const filter = parseReturnListFilter(await searchParams);
  await requireAdmin(returnsHref(filter));
  const { returns, tab, page, totalPages, counts } = await listAdminReturns(filter);

  return (
    <div className="flex flex-col gap-5">
      <PageHeading>{content.title}</PageHeading>
      <FilterTabs
        label={content.tabs.label}
        tabs={(["open", "closed"] as const).map((value) => ({
          label: content.tabs[value],
          count: counts[value],
          href: returnsHref({ tab: value, page: 1 }),
          active: value === tab,
        }))}
      />
      <div className="rounded-card bg-surface p-3 sm:p-5">
        {returns.length === 0 ? (
          <p className="text-muted">{content.list.empty[tab]}</p>
        ) : (
          <ReturnsTable returns={returns} filter={{ tab, page }} />
        )}
        <Pagination
          label={content.pagination}
          page={page}
          totalPages={totalPages}
          hrefOf={(target) => returnsHref({ tab, page: target })}
        />
      </div>
    </div>
  );
}
