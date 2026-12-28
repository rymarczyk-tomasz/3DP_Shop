import type { Metadata } from "next";
import { PageHeading } from "@/components/admin/Details";
import { OrdersBrowser } from "@/components/admin/orders/OrdersBrowser";
import { adminContent } from "@/content/pl/admin";
import { adminOrdersContent as content } from "@/content/pl/admin-orders";
import { ordersHref, parseOrderListFilter } from "@/lib/admin/order-paths";
import { listAdminOrders } from "@/lib/admin/orders";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminOrdersPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminOrdersPage({ searchParams }: AdminOrdersPageProps) {
  const filter = parseOrderListFilter(await searchParams);
  await requireAdmin(ordersHref(filter));
  const list = await listAdminOrders(filter);

  return (
    <div className="flex flex-col gap-5">
      <PageHeading>{content.title}</PageHeading>
      <OrdersBrowser list={list} filter={filter} />
    </div>
  );
}
