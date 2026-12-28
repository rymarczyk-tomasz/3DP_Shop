import type { Metadata } from "next";
import { OrdersBrowser } from "@/components/admin/orders/OrdersBrowser";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent } from "@/content/pl/admin";
import { adminOrdersContent as content } from "@/content/pl/admin-orders";
import { ordersHref, parseOrderListFilter } from "@/lib/admin/order-paths";
import { listAdminOrders } from "@/lib/admin/orders";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminOrdersPageProps = {
  searchParams: Promise<SearchParams>;
};

export default async function AdminOrdersPage({ searchParams }: AdminOrdersPageProps) {
  const filter = parseOrderListFilter(await searchParams);
  await requireAdmin(ordersHref(filter));
  const list = await listAdminOrders(filter);

  return (
    <div className="flex flex-col gap-5">
      <PageHeading size="panel">{content.title}</PageHeading>
      <OrdersBrowser list={list} filter={filter} />
    </div>
  );
}
