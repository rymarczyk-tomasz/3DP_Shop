import Link from "next/link";
import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { Badge, OrderStatusBadge } from "@/components/ui/Badge";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminOrdersContent, parcelProblemLabels } from "@/content/pl/admin-orders";
import { orderHref, type OrderListFilter } from "@/lib/admin/order-paths";
import { cn } from "@/lib/cn";
import { formatDayTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import type { AdminOrderRow } from "@/lib/types/admin-orders";

const { list } = adminOrdersContent;

const cellClasses = "px-3";

function StatusBadges({ order: { status, parcelProblem } }: { order: AdminOrderRow }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <OrderStatusBadge status={status} />
      {parcelProblem && <Badge tone="danger">{parcelProblemLabels[parcelProblem]}</Badge>}
    </span>
  );
}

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
      <TableHead>
        <HeadCell>{list.number}</HeadCell>
        <HeadCell>{list.customer}</HeadCell>
        <HeadCell className={dateClasses}>{list.date}</HeadCell>
        <HeadCell>{list.amount}</HeadCell>
        <HeadCell className="hidden sm:table-cell">{list.status}</HeadCell>
      </TableHead>
      <tbody>
        {orders.map((order) => {
          const isSelected = order.number === selected;
          return (
            <BodyRow
              key={order.number}
              className={cn("hover:bg-surface-2", isSelected && "bg-surface-2")}
            >
              <th
                scope="row"
                className={cn(cellClasses, "py-1.5 text-left align-top sm:align-middle")}
              >
                <Link
                  href={orderHref(order.number, filter)}
                  aria-label={list.open(order.number)}
                  aria-current={isSelected ? "page" : undefined}
                  className={compactLinkStyles("min-w-tap font-bold")}
                >
                  #{order.number}
                </Link>
              </th>
              <td className={cn(cellClasses, "py-3 wrap-anywhere")}>
                {order.customerName || <span className="text-muted">{list.anonymized}</span>}
                <span className="mt-1 block sm:hidden">
                  <StatusBadges order={order} />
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
                <StatusBadges order={order} />
              </td>
            </BodyRow>
          );
        })}
      </tbody>
    </table>
  );
}
