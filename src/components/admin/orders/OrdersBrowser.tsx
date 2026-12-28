import { FilterTabs, Pagination, type FilterTab } from "@/components/admin/ListNavigation";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { orderStatusLabels } from "@/content/pl/ui";
import { OrderStatus } from "@/generated/prisma/enums";
import { ordersHref, type OrderListFilter } from "@/lib/admin/order-paths";
import type { AdminOrderList } from "@/lib/types/admin-orders";
import { ExportOrdersButton } from "./ExportOrdersButton";
import { OrderSearch } from "./OrderSearch";
import { OrdersTable } from "./OrdersTable";

const { tabs, list: listContent, pagination } = adminOrdersContent;

function statusTabs(list: AdminOrderList, status?: OrderStatus): FilterTab[] {
  const tab = (label: string, count: number, value?: OrderStatus) => ({
    label,
    count,
    href: ordersHref({ status: value }),
    active: value === status,
  });
  return [
    tab(tabs.all, list.total),
    ...Object.values(OrderStatus).map((value) =>
      tab(orderStatusLabels[value], list.counts[value], value),
    ),
  ];
}

type OrdersBrowserProps = { list: AdminOrderList; filter: OrderListFilter; selected?: number };

// Search, tabs, list and pages. Shared by the list and by the page of one order, which shows it
// in the left column on a wide screen (screen 21).
export function OrdersBrowser({ list, filter: { status }, selected }: OrdersBrowserProps) {
  return (
    <OrderSearch selected={selected} actions={<ExportOrdersButton status={status} />}>
      <FilterTabs label={tabs.label} tabs={statusTabs(list, status)} />
      <div className="rounded-card bg-surface p-3 sm:p-5">
        {list.orders.length === 0 ? (
          <p className="text-muted">{listContent.empty}</p>
        ) : (
          <OrdersTable
            orders={list.orders}
            filter={{ status, page: list.page }}
            selected={selected}
          />
        )}
        <Pagination
          label={pagination.label}
          page={list.page}
          totalPages={list.totalPages}
          hrefOf={(page) => ordersHref({ status, page })}
        />
      </div>
    </OrderSearch>
  );
}
