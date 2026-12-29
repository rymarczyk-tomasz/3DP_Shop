import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { consentSourceLabel } from "@/content/pl/admin-customers";
import { adminNewsletterContent } from "@/content/pl/admin-newsletter";
import { formatDatePL } from "@/lib/dates";
import type { AdminSubscriber } from "@/lib/types/admin-newsletter";

const { list } = adminNewsletterContent;

const cellClasses = "px-3 py-3";
const wideOnly = "hidden md:table-cell";

// On a phone the source moves under the address, so the table fits 360 px.
export function SubscribersTable({ subscribers }: { subscribers: readonly AdminSubscriber[] }) {
  return (
    <table className="w-full">
      <caption className="sr-only">{list.caption}</caption>
      <TableHead>
        <HeadCell>{list.email}</HeadCell>
        <HeadCell>{list.consent}</HeadCell>
        <HeadCell className={wideOnly}>{list.source}</HeadCell>
      </TableHead>
      <tbody>
        {subscribers.map(({ email, consentAt, source }) => {
          const from = source ? consentSourceLabel(source) : list.unknown;
          return (
            <BodyRow key={email}>
              <th scope="row" className={`${cellClasses} text-left font-normal wrap-anywhere`}>
                {email}
                <span className="block text-[13px] text-muted md:hidden">{from}</span>
              </th>
              <td className={`${cellClasses} whitespace-nowrap text-muted`}>
                {consentAt ? formatDatePL(consentAt) : list.unknown}
              </td>
              <td className={`${cellClasses} ${wideOnly} text-muted`}>{from}</td>
            </BodyRow>
          );
        })}
      </tbody>
    </table>
  );
}
