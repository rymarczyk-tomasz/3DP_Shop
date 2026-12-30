import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/shop/BackLink";
import { adminCustomersContent as content } from "@/content/pl/admin-customers";
import { customerHref, customersHref, parseCustomerView } from "@/lib/admin/customer-paths";
import { getAdminCustomer } from "@/lib/admin/customers";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";
import type { CustomerRef } from "@/lib/types/admin-customers";
import { CustomerDetails } from "./CustomerDetails";

type CustomerPageProps = {
  // Null for an address that cannot be a customer.
  customer: CustomerRef | null;
  searchParams: Promise<SearchParams>;
};

// The page of one customer, with an account or without.
export async function CustomerPage({ customer: ref, searchParams }: CustomerPageProps) {
  const view = parseCustomerView(await searchParams);
  await requireAdmin(ref ? customerHref(ref, view) : customersHref(view));
  const customer = ref && (await getAdminCustomer(ref));
  if (!ref || !customer) notFound();
  // The guest has an account by now.
  if (customer.ref.kind !== ref.kind) redirect(customerHref(customer.ref, view));

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <BackLink href={customersHref(view)} label={content.details.back} />
      <CustomerDetails customer={customer} />
    </div>
  );
}
