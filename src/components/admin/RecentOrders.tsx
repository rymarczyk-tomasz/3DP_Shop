import Link from "next/link";
import { OrderStatusBadge } from "@/components/ui/Badge";
import { adminContent, paymentMethodLabels } from "@/content/pl/admin";
import { orderHref } from "@/lib/admin/order-paths";
import { formatDayTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import type { RecentOrder } from "@/lib/types/admin";

const { recent } = adminContent.dashboard;

const headClasses = "px-3 py-2.5 text-left text-[13px] font-semibold text-muted";
const cellClasses = "px-3 py-3";

// On a phone the date and the payment method are dropped and the status moves under the
// customer, so the table fits 360 px without scrolling.
export function RecentOrders({ orders }: { orders: readonly RecentOrder[] }) {
  return (
    <section className="rounded-card bg-surface p-5">
      <h2 className="text-lg font-bold">{recent.heading}</h2>
      {orders.length === 0 ? (
        <p className="mt-4 text-muted">{recent.empty}</p>
      ) : (
        <table className="mt-3 w-full">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={headClasses}>
                {recent.number}
              </th>
              <th scope="col" className={headClasses}>
                {recent.customer}
              </th>
              <th scope="col" className={`${headClasses} hidden md:table-cell`}>
                {recent.date}
              </th>
              <th scope="col" className={headClasses}>
                {recent.amount}
              </th>
              <th scope="col" className={`${headClasses} hidden md:table-cell`}>
                {recent.payment}
              </th>
              <th scope="col" className={`${headClasses} hidden sm:table-cell`}>
                {recent.status}
              </th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.number} className="border-b border-border last:border-0">
                <th
                  scope="row"
                  className={`${cellClasses} text-left align-top font-bold sm:align-middle`}
                >
                  <Link
                    href={orderHref(order.number)}
                    className="inline-flex min-h-tap min-w-tap items-center text-accent-text underline underline-offset-4"
                  >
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
      )}
    </section>
  );
}
