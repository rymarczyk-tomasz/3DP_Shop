import type { Metadata } from "next";
import { CustomerPage } from "@/components/admin/customers/CustomerPage";
import { adminContent } from "@/content/pl/admin";
import { adminCustomersContent as content } from "@/content/pl/admin-customers";
import type { SearchParams } from "@/lib/search-params";

// Without the name: a title ends up in the browser history.
export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminCustomerPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function AdminCustomerPage({ params, searchParams }: AdminCustomerPageProps) {
  const { id } = await params;
  return <CustomerPage customer={{ kind: "account", id }} searchParams={searchParams} />;
}
