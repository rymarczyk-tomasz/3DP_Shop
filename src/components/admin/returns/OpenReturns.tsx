import Link from "next/link";
import { DashboardCard } from "@/components/admin/DashboardCard";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminContent } from "@/content/pl/admin";
import { returnsContent } from "@/content/pl/returns";
import { returnHref, returnsHref } from "@/lib/admin/return-paths";
import type { Dashboard } from "@/lib/types/admin";
import { DeadlineLabel } from "./DeadlineLabel";

const { returns: content } = adminContent.dashboard;

// The dashboard tile: requests that wait for the owner, the closest deadline first.
export function OpenReturns({ returns: { total, rows } }: { returns: Dashboard["openReturns"] }) {
  return (
    <DashboardCard heading={content.heading} empty={rows.length === 0 && content.empty}>
      <ul className="mt-4 flex flex-col gap-2">
        {rows.map((request) => (
          <li
            key={request.number}
            className="flex flex-wrap items-center justify-between gap-x-4 rounded-field bg-admin-bg px-3 py-1.5"
          >
            <Link href={returnHref(request.number)} className={compactLinkStyles("font-bold")}>
              #{request.number} {returnsContent.typeShort[request.type]}
            </Link>
            <DeadlineLabel deadline={request.deadline} />
          </li>
        ))}
      </ul>
      <Link href={returnsHref()} className={compactLinkStyles("mt-3 font-semibold")}>
        {content.total(total)}
      </Link>
    </DashboardCard>
  );
}
