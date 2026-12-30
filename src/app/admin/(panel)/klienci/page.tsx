import type { Metadata } from "next";
import { CustomerSearch } from "@/components/admin/customers/CustomerSearch";
import { CustomersTable } from "@/components/admin/customers/CustomersTable";
import { ListCard, Pagination } from "@/components/admin/ListNavigation";
import { FilterLink } from "@/components/shop/FilterLink";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent } from "@/content/pl/admin";
import { adminCustomersContent as content } from "@/content/pl/admin-customers";
import { customersHref, parseCustomerView, parseDeletedNotice } from "@/lib/admin/customer-paths";
import { listAdminCustomers } from "@/lib/admin/customers";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminCustomersPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminCustomersPage({ searchParams }: AdminCustomersPageProps) {
  const params = await searchParams;
  const requested = parseCustomerView(params);
  await requireAdmin(customersHref(requested));
  const { customers, page, unconfirmed, totalPages, unconfirmedCount } =
    await listAdminCustomers(requested);
  const notice = parseDeletedNotice(params);

  return (
    <div className="flex flex-col gap-5">
      <PageHeading size="panel">{content.title}</PageHeading>
      {notice && (
        <FormAlert tone={notice === "notified" ? "success" : "error"}>
          {content.deleted[notice]}
        </FormAlert>
      )}
      <CustomerSearch>
        {(unconfirmed || unconfirmedCount > 0) && (
          <nav aria-label={content.filters.label} className="flex flex-wrap gap-2">
            <FilterLink
              href={customersHref()}
              label={content.filters.all}
              isActive={!unconfirmed}
            />
            <FilterLink
              href={customersHref({ page: 1, unconfirmed: true })}
              label={content.filters.unconfirmed(unconfirmedCount)}
              isActive={unconfirmed}
            />
          </nav>
        )}
        <ListCard>
          {customers.length === 0 ? (
            <p className="text-muted">{unconfirmed ? content.filters.empty : content.list.empty}</p>
          ) : (
            <CustomersTable customers={customers} view={{ page, unconfirmed }} />
          )}
          <Pagination
            label={content.pagination}
            page={page}
            totalPages={totalPages}
            hrefOf={(target) => customersHref({ page: target, unconfirmed })}
          />
        </ListCard>
      </CustomerSearch>
    </div>
  );
}
