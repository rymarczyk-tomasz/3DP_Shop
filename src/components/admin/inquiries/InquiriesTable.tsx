import Link from "next/link";
import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminInquiriesContent } from "@/content/pl/admin-inquiries";
import { inquiryHref, type InquiryListFilter } from "@/lib/admin/inquiry-paths";
import { formatDatePL } from "@/lib/dates";
import type { AdminInquiryRow } from "@/lib/types/admin-inquiries";
import { InquiryStatusBadge } from "./InquiryStatusBadge";

const { list } = adminInquiriesContent;

const wideOnly = "hidden md:table-cell";
const cellClasses = "px-3 py-2";

type InquiriesTableProps = { inquiries: readonly AdminInquiryRow[]; filter?: InquiryListFilter };

// On a phone only the number and the text stay, with the status under it.
export function InquiriesTable({ inquiries, filter }: InquiriesTableProps) {
  return (
    <table className="w-full">
      <caption className="sr-only">{list.caption}</caption>
      <TableHead>
        <HeadCell>{list.number}</HeadCell>
        <HeadCell>{list.about}</HeadCell>
        <HeadCell className={wideOnly}>{list.email}</HeadCell>
        <HeadCell className={wideOnly}>{list.date}</HeadCell>
        <HeadCell className={wideOnly}>{list.status}</HeadCell>
      </TableHead>
      <tbody>
        {inquiries.map(({ number, about, email, photos, status, createdAt }) => (
          <BodyRow key={number} className="hover:bg-surface-2">
            <th scope="row" className={`${cellClasses} text-left align-top md:align-middle`}>
              <Link
                href={inquiryHref(number, filter)}
                aria-label={list.open(number)}
                className={compactLinkStyles("min-w-tap font-bold")}
              >
                #{number}
              </Link>
            </th>
            <td className={`${cellClasses} wrap-anywhere`}>
              <span className="line-clamp-2">{about}</span>
              {photos > 0 && <span className="text-[13px] text-muted">{list.photos(photos)}</span>}
              <span className="mt-1 block md:hidden">
                <InquiryStatusBadge status={status} />
              </span>
            </td>
            <td className={`${cellClasses} ${wideOnly} wrap-anywhere`}>{email}</td>
            <td className={`${cellClasses} ${wideOnly} whitespace-nowrap text-muted`}>
              {formatDatePL(createdAt)}
            </td>
            <td className={`${cellClasses} ${wideOnly}`}>
              <InquiryStatusBadge status={status} />
            </td>
          </BodyRow>
        ))}
      </tbody>
    </table>
  );
}
