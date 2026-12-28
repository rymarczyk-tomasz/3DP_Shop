import Link from "next/link";
import { OrderStatusBadge } from "@/components/ui/Badge";
import { adminContent, paymentMethodLabels } from "@/content/pl/admin";
import { orderHref } from "@/lib/admin/order-paths";
import { formatDayTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import type { RecentOrder } from "@/lib/types/admin";
import { DashboardCard } from "./DashboardCard";
import { textLinkStyles } from "./Details";
import { HeadCell } from "./HeadCell";

const { recent } = adminContent.dashboard;

const cellClasses = "px-3 py-3";

// On a phone the date and the payment method are dropped and the status moves under the
// customer, so the table fits 360 px without scrolling.
export function RecentOrders({ orders }: { orders: readonly RecentOrder[] }) {
  return (
    <DashboardCard heading={recent.heading} empty={orders.length === 0 && recent.empty}>
      <table className="mt-3 w-full">
        <thead>
          <tr className="border-b border-border">
            <HeadCell>{recent.number}</HeadCell>
            <HeadCell>{recent.customer}</HeadCell>
            <HeadCell className="hidden md:table-cell">{recent.date}</HeadCell>
            <HeadCell>{recent.amount}</HeadCell>
            <HeadCell className="hidden md:table-cell">{recent.payment}</HeadCell>
            <HeadCell className="hidden sm:table-cell">{recent.status}</HeadCell>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.number} className="border-b border-border last:border-0">
              <th
                scope="row"
                className={`${cellClasses} text-left align-top font-bold sm:align-middle`}
              >
                <Link href={orderHref(order.number)} className={textLinkStyles("min-w-tap")}>
                  #{order.number}
                </Link>
              </th>
              <td className={`${cellClasses} wrap-anywhere`}>
                {order.customerName || <span className="text-muted">{recent.anonymized}</span>}
                <span className="mt-1 block sm:hidden">
                  <OrderStatusBadge status={order.status} />
                </span>
              </td>
              <td className={`${cellClasses} hidden text-muted md:table-cell`}>
                {formatDayTimePL(order.createdAt)}
              </td>
              <td
                className={`${cellClasses} align-top font-bold whitespace-nowrap sm:align-middle`}
              >
                {formatPLN(order.totalGross)}
              </td>
              <td className={`${cellClasses} hidden text-muted md:table-cell`}>
                {paymentMethodLabels[order.paymentMethod]}
              </td>
              <td className={`${cellClasses} hidden sm:table-cell`}>
                <OrderStatusBadge status={order.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </DashboardCard>
  );
}
