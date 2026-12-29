import { CheckCircle2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { alertsContent as content } from "@/content/pl/alerts";
import { orderHref } from "@/lib/admin/order-paths";
import type { ShopAlerts } from "@/lib/alerts/current";
import type { AlertKind } from "@/lib/alerts/kinds";
import { formatDateTimePL } from "@/lib/dates";
import { DashboardCard } from "./DashboardCard";

function AlertDetails({ kind, alerts }: { kind: AlertKind; alerts: ShopAlerts }) {
  const { staleJobs, undelivered } = alerts;
  if (kind === "jobs") {
    return <p>{staleJobs.length > 0 ? content.jobs.list(staleJobs) : content.jobs.neverStarted}</p>;
  }
  if (kind !== "undelivered_emails") return null;
  return (
    <p>
      {content.undelivered.count(undelivered.total)} {content.undelivered.orders}{" "}
      {undelivered.orderNumbers.map((number) => (
        <Link key={number} href={orderHref(number)} className={compactLinkStyles("mr-3")}>
          #{number}
        </Link>
      ))}
    </p>
  );
}

// What has stopped working, and for a few days what works again. Nothing on a normal day.
export function AlertsCard({ alerts }: { alerts: ShopAlerts }) {
  const { open, recovered } = alerts;
  if (open.length === 0 && recovered.length === 0) return null;
  return (
    <DashboardCard heading={open.length > 0 ? content.heading : content.headingRecovered}>
      <ul className="mt-3 flex flex-col gap-3">
        {open.map(({ kind, since }) => (
          <li key={kind} className="flex gap-3 rounded-option bg-danger-soft p-4">
            <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
            <div className="min-w-0 space-y-1">
              <p className="font-bold text-danger">{content.texts[kind].title}</p>
              {since && <p className="text-[13px]">{content.since(formatDateTimePL(since))}</p>}
              <p>{content.texts[kind].text}</p>
              <AlertDetails kind={kind} alerts={alerts} />
            </div>
          </li>
        ))}
        {recovered.map(({ kind, at }) => (
          <li key={kind} className="flex gap-3 px-4 py-1">
            <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
            <p>
              {content.texts[kind].recovered}{" "}
              <span className="text-muted">({formatDateTimePL(at)})</span>
            </p>
          </li>
        ))}
      </ul>
    </DashboardCard>
  );
}
