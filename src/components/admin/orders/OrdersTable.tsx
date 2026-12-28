import Link from "next/link";
import { OrderStatusBadge } from "@/components/ui/Badge";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { orderHref, type OrderListFilter } from "@/lib/admin/order-paths";
import { cn } from "@/lib/cn";
import { formatDayTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import type { AdminOrderRow } from "@/lib/types/admin-orders";

const { list } = adminOrdersContent;

const headClasses = "px-3 py-2.5 text-left text-[13px] font-semibold text-muted";
const cellClasses = "px-3";

type OrdersTableProps = {
  orders: readonly AdminOrderRow[];
  filter?: OrderListFilter;
  // The order open in the panel next to the list.
  selected?: number;
};

// On a phone, and next to an open order, the date is dropped; on a phone the status also moves
// under the customer, so the table fits 360 px without scrolling.
export function OrdersTable({ orders, filter, selected }: OrdersTableProps) {
  const dateClasses = selected === undefined ? "hidden md:table-cell" : "hidden 2xl:table-cell";
  return (
    <table className="w-full">
      <caption className="sr-only">{list.caption}</caption>
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className={headClasses}>
            {list.number}
          </th>
          <th scope="col" className={headClasses}>
            {list.customer}
          </th>
          <th scope="col" className={cn(headClasses, dateClasses)}>
            {list.date}
          </th>
          <th scope="col" className={headClasses}>
            {list.amount}
          </th>
          <th scope="col" className={cn(headClasses, "hidden sm:table-cell")}>
            {list.status}
          </th>
        </tr>
      </thead>
      <tbody>
        {orders.map((order) => {
          const isSelected = order.number === selected;
          return (
            <tr
              key={order.number}
              className={cn(
                "border-b border-border last:border-0 hover:bg-surface-2",
                isSelected && "bg-surface-2",
              )}
            >
              <th
                scope="row"
                className={cn(cellClasses, "py-1.5 text-left align-top sm:align-middle")}
              >
                <Link
                  href={orderHref(order.number, filter)}
                  aria-label={list.open(order.number)}
                  aria-current={isSelected ? "page" : undefined}
                  className="inline-flex min-h-tap min-w-tap items-center font-bold text-accent-text underline underline-offset-4"
                >
                  #{order.number}
                </Link>
              </th>
              <td className={cn(cellClasses, "py-3 wrap-anywhere")}>
                {order.customerName || <span className="text-muted">{list.anonymized}</span>}
                <span className="mt-1 block sm:hidden">
                  <OrderStatusBadge status={order.status} />
                </span>
              </td>
              <td className={cn(cellClasses, "text-muted", dateClasses)}>
                {formatDayTimePL(order.createdAt)}
              </td>
              <td
                className={cn(
                  cellClasses,
                  "py-3 align-top font-bold whitespace-nowrap sm:align-middle",
                )}
              >
                {formatPLN(order.totalGross)}
              </td>
              <td className={cn(cellClasses, "hidden sm:table-cell")}>
                <OrderStatusBadge status={order.status} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
