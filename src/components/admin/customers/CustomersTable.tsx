import Link from "next/link";
import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { Badge } from "@/components/ui/Badge";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminCustomersContent } from "@/content/pl/admin-customers";
import { customerHref } from "@/lib/admin/customer-paths";
import { formatDatePL } from "@/lib/dates";
import type { AdminCustomerRow } from "@/lib/types/admin-customers";

const { list, types } = adminCustomersContent;

const cellClasses = "px-3 py-2";
const wideOnly = "hidden md:table-cell";

type CustomerKind = { customer: Pick<AdminCustomerRow, "ref" | "confirmed"> };

export function CustomerTypeBadge({ customer: { ref, confirmed } }: CustomerKind) {
  if (ref.kind === "guest") return <Badge tone="neutral">{types.guest}</Badge>;
  return confirmed ? (
    <Badge tone="info">{types.account}</Badge>
  ) : (
    <Badge tone="neutral">{types.unconfirmed}</Badge>
  );
}

type CustomersTableProps = {
  customers: readonly AdminCustomerRow[];
  // The page of the list, for the way back.
  page?: number;
};

// On a phone the type moves under the customer and the date is dropped, so the table fits 360 px.
export function CustomersTable({ customers, page }: CustomersTableProps) {
  return (
    <table className="w-full">
      <caption className="sr-only">{list.caption}</caption>
      <TableHead>
        <HeadCell>{list.customer}</HeadCell>
        <HeadCell className={wideOnly}>{list.type}</HeadCell>
        <HeadCell>{list.orders}</HeadCell>
        <HeadCell className={wideOnly}>{list.lastOrder}</HeadCell>
      </TableHead>
      <tbody>
        {customers.map((customer) => {
          const name = customer.name || list.noName;
          const href = customerHref(customer.ref, page);
          return (
            <BodyRow key={href} className="hover:bg-surface-2">
              <th scope="row" className={`${cellClasses} text-left font-normal wrap-anywhere`}>
                <Link
                  href={href}
                  aria-label={list.open(name)}
                  className={compactLinkStyles("font-bold")}
                >
                  <span className="min-w-0">{name}</span>
                </Link>
                <span className="block text-[13px] text-muted">{customer.email}</span>
                <span className="mt-1 block md:hidden">
                  <CustomerTypeBadge customer={customer} />
                </span>
              </th>
              <td className={`${cellClasses} ${wideOnly}`}>
                <CustomerTypeBadge customer={customer} />
              </td>
              <td className={cellClasses}>{customer.orders}</td>
              <td className={`${cellClasses} ${wideOnly} text-muted`}>
                {customer.lastOrderAt ? formatDatePL(customer.lastOrderAt) : list.noOrders}
              </td>
            </BodyRow>
          );
        })}
      </tbody>
    </table>
  );
}
