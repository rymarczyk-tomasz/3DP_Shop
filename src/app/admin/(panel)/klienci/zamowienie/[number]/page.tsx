import type { Metadata } from "next";
import { CustomerPage } from "@/components/admin/customers/CustomerPage";
import { adminContent } from "@/content/pl/admin";
import { adminCustomersContent as content } from "@/content/pl/admin-customers";
import { parseOrderNumber } from "@/lib/admin/order-paths";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminOrderCustomerPageProps = {
  params: Promise<{ number: string }>;
  searchParams: Promise<SearchParams>;
};

// The customer who placed an order. A guest has no id, so the number of any of their orders leads
// here; an order of an account leads on to the account.
export default async function AdminOrderCustomerPage({
  params,
  searchParams,
}: AdminOrderCustomerPageProps) {
  const orderNumber = parseOrderNumber((await params).number);
  return (
    <CustomerPage
      customer={orderNumber === null ? null : { kind: "guest", orderNumber }}
      searchParams={searchParams}
    />
  );
}
