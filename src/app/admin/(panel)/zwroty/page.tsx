import type { Metadata } from "next";
import { FilterTabs, ListCard, Pagination } from "@/components/admin/ListNavigation";
import { ReturnsTable } from "@/components/admin/returns/ReturnsTable";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent } from "@/content/pl/admin";
import { adminReturnsContent as content } from "@/content/pl/admin-returns";
import { parseReturnListFilter, returnsHref } from "@/lib/admin/return-paths";
import { listAdminReturns } from "@/lib/admin/returns";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminReturnsPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminReturnsPage({ searchParams }: AdminReturnsPageProps) {
  const filter = parseReturnListFilter(await searchParams);
  await requireAdmin(returnsHref(filter));
  const { returns, tab, page, totalPages, counts } = await listAdminReturns(filter);

  return (
    <div className="flex flex-col gap-5">
      <PageHeading size="panel">{content.title}</PageHeading>
      <FilterTabs
        label={content.tabs.label}
        tabs={(["open", "closed"] as const).map((value) => ({
          label: content.tabs[value],
          count: counts[value],
          href: returnsHref({ tab: value, page: 1 }),
          active: value === tab,
        }))}
      />
      <ListCard>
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
      </ListCard>
    </div>
  );
}
