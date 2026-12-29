import { adminContent } from "@/content/pl/admin";
import { formatPLN, sumGrosze } from "@/lib/money";
import { cn } from "@/lib/cn";
import { DashboardCard } from "./DashboardCard";

const share = (gross: number, range: number) =>
  `${Math.round((Math.abs(gross) * 1000) / range) / 10}%`;

// A day, a week or a month.
export type SalesBar = {
  // Under the chart, for the first, the middle and the last bar.
  label: string;
  // In the tooltip and in the table for screen readers.
  name: string;
  gross: number;
};

type SalesChartProps = {
  bars: readonly SalesBar[];
  texts: {
    heading: string;
    unit: string;
    // The heading of the bars in the table for screen readers.
    column: string;
    empty: string;
    summary: (total: string) => string;
  };
};

// Bars drawn with CSS, without a chart library. A bar with more refunds than sales hangs below
// the zero line in another colour. Screen readers get the same numbers as a table.
export function SalesChart({ bars, texts }: SalesChartProps) {
  const max = Math.max(...bars.map(({ gross }) => gross), 0);
  const min = Math.min(...bars.map(({ gross }) => gross), 0);
  const range = max - min;
  const total = sumGrosze(bars.map(({ gross }) => gross));
  const labelled = new Set([0, Math.floor((bars.length - 1) / 2), bars.length - 1]);

  return (
    <DashboardCard heading={texts.heading} aside={texts.unit}>
      {range === 0 ? (
        <p className="mt-6 text-muted">{texts.empty}</p>
      ) : (
        <div aria-hidden className="mt-6">
          <div
            className={cn("flex h-48", bars.length > 20 ? "gap-0.5 sm:gap-1" : "gap-1.5 sm:gap-2")}
          >
            {bars.map(({ name, gross }) => (
              <div
                key={name}
                title={`${name}: ${formatPLN(gross)}`}
                className="flex flex-1 flex-col"
              >
                <div className="flex items-end" style={{ height: share(max, range) }}>
                  {gross >= 0 && (
                    <div
                      className="min-h-0.5 w-full rounded-t-md bg-accent-ui"
                      style={{ height: max > 0 ? share(gross, max) : 0 }}
                    />
                  )}
                </div>
                {gross < 0 && (
                  <div
                    className="min-h-0.5 rounded-b-md bg-danger-border"
                    style={{ height: share(gross, range) }}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-[13px] text-muted">
            {bars.map(
              ({ name, label }, index) => labelled.has(index) && <span key={name}>{label}</span>,
            )}
          </div>
        </div>
      )}

      <table className="sr-only">
        <caption>{texts.summary(formatPLN(total))}</caption>
        <thead>
          <tr>
            <th scope="col">{texts.column}</th>
            <th scope="col">{adminContent.sales}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map(({ name, gross }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{formatPLN(gross)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </DashboardCard>
  );
}
