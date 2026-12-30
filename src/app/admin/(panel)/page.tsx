import type { Metadata } from "next";
import { KpiCard } from "@/components/admin/KpiCard";
import { AlertsCard } from "@/components/admin/AlertsCard";
import { LaunchCard } from "@/components/admin/LaunchCard";
import { ParcelsToCheck } from "@/components/admin/ParcelsToCheck";
import { PendingReviews } from "@/components/admin/reviews/PendingReviews";
import { OpenReturns } from "@/components/admin/returns/OpenReturns";
import { RecentOrders } from "@/components/admin/RecentOrders";
import { SalesChart } from "@/components/admin/SalesChart";
import { ToPrintList } from "@/components/admin/ToPrintList";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { TextLink } from "@/components/ui/TextLink";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { maintenanceFormContent } from "@/content/pl/maintenance-form";
import { ordersHref } from "@/lib/admin/order-paths";
import { getDashboard } from "@/lib/admin/dashboard";
import { getLaunchChecklist } from "@/lib/admin/launch-checklist";
import { requireAdmin } from "@/lib/auth/session";
import { formatWeekdayDatePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import { fetchMaintenance } from "@/lib/settings/maintenance";
import { formatDayMonthKeyPL } from "@/lib/warsaw-day";

const { dashboard: content } = adminContent;

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.title) },
};

export default async function AdminDashboardPage() {
  await requireAdmin(adminPaths.dashboard);
  const now = new Date();
  const [dashboard, launch, { previewKey }] = await Promise.all([
    getDashboard(now),
    getLaunchChecklist(),
    fetchMaintenance(),
  ]);
  const { sales } = dashboard;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <PageHeading size="panel">{content.heading}</PageHeading>
        <p className="text-muted">{formatWeekdayDatePL(now)}</p>
      </header>

      {previewKey && (
        <FormAlert tone="error" role="status">
          {maintenanceFormContent.reminder}{" "}
          <TextLink href={adminPaths.maintenance}>{maintenanceFormContent.reminderLink}</TextLink>
        </FormAlert>
      )}
      <AlertsCard alerts={dashboard.alerts} />
      <LaunchCard checklist={launch} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <KpiCard
          label={content.kpi.sales}
          value={formatPLN(sales.currentGross)}
          hint={
            sales.changePercent === null
              ? content.kpi.salesNoComparison
              : content.kpi.salesChange(sales.changePercent)
          }
        />
        <KpiCard
          label={content.kpi.toShip}
          value={dashboard.toShipCount}
          hint={content.kpi.toShipHint}
          href={ordersHref({ status: "PAID" })}
          tone="accent"
        />
        <KpiCard
          label={content.kpi.transfers}
          value={dashboard.transfersToConfirmCount}
          hint={content.kpi.transfersHint}
          href={ordersHref({ status: "AWAITING_PAYMENT" })}
          tone="info"
        />
        <KpiCard
          label={content.kpi.orders}
          value={sales.orderCount}
          hint={content.kpi.averageBasket(formatPLN(sales.averageBasketGross))}
        />
        <KpiCard
          label={content.kpi.toPrint}
          value={dashboard.toPrint.total}
          hint={content.kpi.toPrintHint(dashboard.toPrint.total)}
          tone="info"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <SalesChart
          texts={content.chart}
          bars={dashboard.dailySales.map(({ day, gross }) => ({
            label: formatDayMonthKeyPL(day),
            name: formatDayMonthKeyPL(day),
            gross,
          }))}
        />
        <ToPrintList rows={dashboard.toPrint.rows} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <RecentOrders orders={dashboard.recentOrders} />
        <div className="flex flex-col gap-5">
          <ParcelsToCheck parcels={dashboard.parcels} />
          <PendingReviews count={dashboard.pendingReviews} />
          <OpenReturns returns={dashboard.openReturns} />
        </div>
      </div>
    </div>
  );
}
