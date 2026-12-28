import { adminContent } from "@/content/pl/admin";
import { formatPLN, sumGrosze } from "@/lib/money";
import type { DailySales } from "@/lib/types/admin";
import { DashboardCard } from "./DashboardCard";

const { chart } = adminContent.dashboard;

// "2026-11-02" → "02.11"
const dayLabel = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

const share = (gross: number, range: number) =>
  `${Math.round((Math.abs(gross) * 1000) / range) / 10}%`;

// Bars drawn with CSS, without a chart library. A day with more refunds than sales hangs below
// the zero line in another colour. Screen readers get the same numbers as a table.
export function SalesChart({ days }: { days: readonly DailySales[] }) {
  const max = Math.max(...days.map(({ gross }) => gross), 0);
  const min = Math.min(...days.map(({ gross }) => gross), 0);
  const range = max - min;
  const total = sumGrosze(days.map(({ gross }) => gross));
  const labelled = new Set([0, Math.floor((days.length - 1) / 2), days.length - 1]);

  return (
    <DashboardCard heading={chart.heading} aside={chart.unit}>
      {range === 0 ? (
        <p className="mt-6 text-muted">{chart.empty}</p>
      ) : (
        <div aria-hidden className="mt-6">
          <div className="flex h-48 gap-1.5 sm:gap-2">
            {days.map(({ day, gross }) => (
              <div
                key={day}
                title={`${dayLabel(day)}: ${formatPLN(gross)}`}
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
          <div className="mt-3 flex gap-1.5 text-[13px] text-muted sm:gap-2">
            {days.map(({ day }, index) => (
              <span key={day} className="flex-1 text-center whitespace-nowrap">
                {labelled.has(index) ? dayLabel(day) : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      <table className="sr-only">
        <caption>{chart.summary(formatPLN(total))}</caption>
        <thead>
          <tr>
            <th scope="col">{chart.day}</th>
            <th scope="col">{chart.amount}</th>
          </tr>
        </thead>
        <tbody>
          {days.map(({ day, gross }) => (
            <tr key={day}>
              <th scope="row">{dayLabel(day)}</th>
              <td>{formatPLN(gross)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </DashboardCard>
  );
}
