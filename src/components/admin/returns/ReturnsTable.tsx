import Link from "next/link";
import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminReturnsContent } from "@/content/pl/admin-returns";
import { returnsContent } from "@/content/pl/returns";
import { returnHref, type ReturnListFilter } from "@/lib/admin/return-paths";
import { formatDatePL } from "@/lib/dates";
import type { AdminReturnRow } from "@/lib/types/admin-returns";
import { DeadlineLabel } from "./DeadlineLabel";
import { ReturnStatusBadge } from "./ReturnStatusBadge";

const { list } = adminReturnsContent;

const wideOnly = "hidden md:table-cell";
const cellClasses = "px-3 py-2";

type ReturnsTableProps = { returns: readonly AdminReturnRow[]; filter: ReturnListFilter };

// On a phone only the number, the type and the deadline stay, with the status under the type, so
// the table fits 360 px without scrolling.
export function ReturnsTable({ returns, filter }: ReturnsTableProps) {
  return (
    <table className="w-full">
      <caption className="sr-only">{list.caption}</caption>
      <TableHead>
        <HeadCell>{list.number}</HeadCell>
        <HeadCell>{list.type}</HeadCell>
        <HeadCell className={wideOnly}>{list.customer}</HeadCell>
        <HeadCell className={wideOnly}>{list.order}</HeadCell>
        <HeadCell className={wideOnly}>{list.date}</HeadCell>
        <HeadCell>{list.deadline}</HeadCell>
        <HeadCell className={wideOnly}>{list.status}</HeadCell>
      </TableHead>
      <tbody>
        {returns.map((request) => (
          <BodyRow key={request.number} className="hover:bg-surface-2">
            <th scope="row" className={`${cellClasses} text-left`}>
              <Link
                href={returnHref(request.number, filter)}
                aria-label={list.open(request.number)}
                className={compactLinkStyles("min-w-tap font-bold")}
              >
                #{request.number}
              </Link>
            </th>
            <td className={cellClasses}>
              {returnsContent.typeShort[request.type]}
              <span className="mt-1 block md:hidden">
                <ReturnStatusBadge status={request.status} />
              </span>
            </td>
            <td className={`${cellClasses} ${wideOnly} wrap-anywhere`}>
              {request.customerName || <span className="text-muted">{list.anonymized}</span>}
            </td>
            <td className={`${cellClasses} ${wideOnly}`}>#{request.orderNumber}</td>
            <td className={`${cellClasses} ${wideOnly} text-muted`}>
              {formatDatePL(request.createdAt)}
            </td>
            <td className={cellClasses}>
              <DeadlineLabel deadline={request.deadline} />
            </td>
            <td className={`${cellClasses} ${wideOnly}`}>
              <ReturnStatusBadge status={request.status} />
            </td>
          </BodyRow>
        ))}
      </tbody>
    </table>
  );
}
