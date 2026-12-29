import type { Metadata } from "next";
import { KpiCard } from "@/components/admin/KpiCard";
import { CodeReport } from "@/components/admin/reports/CodeReport";
import { PeriodPicker } from "@/components/admin/reports/PeriodPicker";
import { ProductReport } from "@/components/admin/reports/ProductReport";
import { SalesBreakdown } from "@/components/admin/reports/SalesBreakdown";
import { SalesChart } from "@/components/admin/SalesChart";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { SectionCard } from "@/components/ui/SectionCard";
import { adminContent } from "@/content/pl/admin";
import { adminReportsContent as content } from "@/content/pl/admin-reports";
import { parseReportPeriod, reportsHref } from "@/lib/admin/report-paths";
import { getSalesReports } from "@/lib/admin/sales";
import {
  averageBasketOf,
  chartStepOf,
  netSalesOf,
  refundedGrossOf,
  salesBySteps,
  totalSales,
} from "@/lib/admin/sales-figures";
import { requireAdmin } from "@/lib/auth/session";
import { formatPLN } from "@/lib/money";
import type { SearchParams } from "@/lib/search-params";
import { formatDayKeyPL, formatDayMonthKeyPL } from "@/lib/warsaw-day";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminReportsPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminReportsPage({ searchParams }: AdminReportsPageProps) {
  const now = new Date();
  const { period, refused } = parseReportPeriod(await searchParams, now);
  await requireAdmin(reportsHref(period));
  const { days, products, codes } = await getSalesReports(period);
  const sales = totalSales(days);
  const net = netSalesOf(sales);
  const step = chartStepOf(period);
  const { kpi, chart, rules } = content;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <PageHeading size="panel">{content.title}</PageHeading>
        <p className="text-muted">
          {content.lead(formatDayKeyPL(period.from), formatDayKeyPL(period.to))}
        </p>
      </header>
      {refused && <FormAlert tone="error">{content.period.refused}</FormAlert>}
      <PeriodPicker period={period} now={now} />

      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <KpiCard label={kpi.sales} value={formatPLN(net)} hint={kpi.salesHint} tone="accent" />
        <KpiCard
          label={kpi.orders}
          value={sales.orders}
          hint={kpi.averageBasket(formatPLN(averageBasketOf(sales)))}
        />
        <KpiCard
          label={kpi.refunds}
          value={formatPLN(refundedGrossOf(sales))}
          hint={kpi.refundsHint}
        />
        <KpiCard
          label={kpi.discounts}
          value={formatPLN(sales.codeDiscountGross + sales.bundleDiscountGross)}
          hint={kpi.discountsHint}
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <SalesChart
          texts={{ ...chart, unit: chart.units[step] }}
          bars={salesBySteps(days, step).map(({ from, to, gross }) => ({
            label: step === "month" ? formatDayKeyPL(from).slice(3) : formatDayMonthKeyPL(from),
            name:
              from === to
                ? formatDayKeyPL(from)
                : chart.range(formatDayKeyPL(from), formatDayKeyPL(to)),
            gross,
          }))}
        />
        <SalesBreakdown sales={sales} period={period} />
      </div>

      <ProductReport
        products={products}
        period={period}
        shippingGross={sales.shippingGross - sales.refundedShippingGross}
        salesGross={net}
      />
      <CodeReport codes={codes} period={period} />

      <SectionCard title={rules.title}>
        <ul className="list-disc space-y-2 pl-5 text-muted">
          {rules.items.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
}
