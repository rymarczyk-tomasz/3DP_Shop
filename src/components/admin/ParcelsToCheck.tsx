import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminContent } from "@/content/pl/admin";
import { parcelProblemLabels } from "@/content/pl/admin-orders";
import { orderHref } from "@/lib/admin/order-paths";
import { formatDayMonthPL } from "@/lib/dates";
import type { Dashboard } from "@/lib/types/admin";
import { DashboardCard } from "./DashboardCard";

const { parcels: content } = adminContent.dashboard;

// Shown only when a parcel comes back or stands still.
export function ParcelsToCheck({ parcels: { total, rows } }: { parcels: Dashboard["parcels"] }) {
  if (total === 0) return null;
  return (
    <DashboardCard heading={content.heading}>
      <ul className="mt-4 flex flex-col gap-2">
        {rows.map(({ number, problem, since }) => (
          <li
            key={number}
            className="flex flex-wrap items-center justify-between gap-x-4 rounded-field bg-admin-bg px-3 py-1.5"
          >
            <Link href={orderHref(number)} className={compactLinkStyles("min-w-tap font-bold")}>
              #{number}
            </Link>
            <span className="text-[13px] text-muted">{content.since(formatDayMonthPL(since))}</span>
            <Badge tone="danger">{parcelProblemLabels[problem]}</Badge>
          </li>
        ))}
      </ul>
      {total > rows.length && <p className="mt-3 text-muted">{content.total(total)}</p>}
    </DashboardCard>
  );
}
