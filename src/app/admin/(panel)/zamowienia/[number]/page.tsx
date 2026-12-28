import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderDetails } from "@/components/admin/orders/OrderDetails";
import { OrdersBrowser } from "@/components/admin/orders/OrdersBrowser";
import { BackLink } from "@/components/shop/BackLink";
import { adminContent } from "@/content/pl/admin";
import { adminOrdersContent as content } from "@/content/pl/admin-orders";
import { getAdminOrder } from "@/lib/admin/order-details";
import {
  orderHref,
  ordersHref,
  parseOrderListFilter,
  parseOrderNumber,
} from "@/lib/admin/order-paths";
import { listAdminOrders } from "@/lib/admin/orders";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

type AdminOrderPageProps = {
  params: Promise<{ number: string }>;
  searchParams: Promise<SearchParams>;
};

// Only the number from the address: metadata runs without its own admin check.
export async function generateMetadata({ params }: AdminOrderPageProps): Promise<Metadata> {
  const number = parseOrderNumber((await params).number);
  return {
    title: {
      absolute: adminContent.metaTitle(
        number === null ? content.title : content.orderTitle(number),
      ),
    },
  };
}

// Screen 21: the list on the left and the order on the right from xl; below it only the order.
export default async function AdminOrderPage({ params, searchParams }: AdminOrderPageProps) {
  const number = parseOrderNumber((await params).number);
  const filter = parseOrderListFilter(await searchParams);
  await requireAdmin(number === null ? ordersHref(filter) : orderHref(number, filter));
  if (number === null) notFound();
  const [order, list] = await Promise.all([getAdminOrder(number), listAdminOrders(filter)]);
  if (!order) notFound();

  return (
    <div className="flex flex-col gap-4">
      <BackLink href={ordersHref(filter)} label={content.details.back} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
        <div className="hidden xl:block">
          <OrdersBrowser list={list} filter={filter} selected={order.number} />
        </div>
        <OrderDetails order={order} />
      </div>
    </div>
  );
}
