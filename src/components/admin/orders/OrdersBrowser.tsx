import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { iconButtonStyles } from "@/components/ui/IconButton";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { orderStatusLabels } from "@/content/pl/ui";
import { OrderStatus } from "@/generated/prisma/enums";
import { ordersHref, type OrderListFilter } from "@/lib/admin/order-paths";
import { cn } from "@/lib/cn";
import type { AdminOrderList } from "@/lib/types/admin-orders";
import { ExportOrdersButton } from "./ExportOrdersButton";
import { OrderSearch } from "./OrderSearch";
import { OrdersTable } from "./OrdersTable";

const { tabs, list: listContent, pagination } = adminOrdersContent;

function StatusTabs({ list, status }: { list: AdminOrderList; status?: OrderStatus }) {
  const items = [
    { value: undefined, label: tabs.all, count: list.total },
    ...Object.values(OrderStatus).map((value) => ({
      value,
      label: orderStatusLabels[value],
      count: list.counts[value],
    })),
  ];
  return (
    <nav aria-label={tabs.label}>
      <ul className="flex flex-wrap gap-2">
        {items.map(({ value, label, count }) => {
          const active = value === status;
          return (
            <li key={label}>
              <Link
                href={ordersHref({ status: value })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-tap items-center gap-1.5 rounded-full px-4 text-sm font-bold",
                  active ? "bg-accent text-on-accent" : "bg-surface hover:bg-surface-2",
                )}
              >
                {label} <span className={active ? undefined : "text-muted"}>{count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Pages({ list, status }: { list: AdminOrderList; status?: OrderStatus }) {
  const { page, totalPages } = list;
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={pagination.label} className="mt-4 flex items-center justify-center gap-4">
      {page > 1 && (
        <Link
          href={ordersHref({ status, page: page - 1 })}
          rel="prev"
          aria-label={pagination.previous}
          className={iconButtonStyles()}
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
      )}
      <span>{pagination.position(page, totalPages)}</span>
      {page < totalPages && (
        <Link
          href={ordersHref({ status, page: page + 1 })}
          rel="next"
          aria-label={pagination.next}
          className={iconButtonStyles()}
        >
          <ChevronRight aria-hidden className="size-5" />
        </Link>
      )}
    </nav>
  );
}

type OrdersBrowserProps = { list: AdminOrderList; filter: OrderListFilter; selected?: number };

// Search, tabs, list and pages. Shared by the list and by the page of one order, which shows it
// in the left column on a wide screen (screen 21).
export function OrdersBrowser({ list, filter: { status }, selected }: OrdersBrowserProps) {
  return (
    <OrderSearch selected={selected} actions={<ExportOrdersButton status={status} />}>
      <StatusTabs list={list} status={status} />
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
        <Pages list={list} status={status} />
      </div>
    </OrderSearch>
  );
}
