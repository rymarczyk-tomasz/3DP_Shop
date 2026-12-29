import type { Metadata } from "next";
import { CustomerSearch } from "@/components/admin/customers/CustomerSearch";
import { CustomersTable } from "@/components/admin/customers/CustomersTable";
import { ListCard, Pagination } from "@/components/admin/ListNavigation";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent } from "@/content/pl/admin";
import { adminCustomersContent as content } from "@/content/pl/admin-customers";
import { customersHref, parseCustomerPage, parseDeletedNotice } from "@/lib/admin/customer-paths";
import { listAdminCustomers } from "@/lib/admin/customers";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminCustomersPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminCustomersPage({ searchParams }: AdminCustomersPageProps) {
  const params = await searchParams;
  const requested = parseCustomerPage(params);
  await requireAdmin(customersHref(requested));
  const { customers, page, totalPages } = await listAdminCustomers(requested);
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
        <ListCard>
          {customers.length === 0 ? (
            <p className="text-muted">{content.list.empty}</p>
          ) : (
            <CustomersTable customers={customers} page={page} />
          )}
          <Pagination
            label={content.pagination}
            page={page}
            totalPages={totalPages}
            hrefOf={customersHref}
          />
        </ListCard>
      </CustomerSearch>
    </div>
  );
}
