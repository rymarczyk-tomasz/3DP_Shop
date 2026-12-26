import { adminContent } from "@/content/pl/admin";
import { formatPLN, sumGrosze } from "@/lib/money";
import type { DailySales } from "@/lib/types/admin";

const { chart } = adminContent.dashboard;

// "2026-11-02" → "02.11"
const dayLabel = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

// Bars drawn with CSS, without a chart library. A day with more refunds than sales shows as an
// empty day. Screen readers get the same numbers as a table.
export function SalesChart({ days }: { days: readonly DailySales[] }) {
  const max = Math.max(...days.map(({ gross }) => gross), 0);
  const total = sumGrosze(days.map(({ gross }) => gross));
  const labelled = new Set([0, Math.floor((days.length - 1) / 2), days.length - 1]);

  return (
    <section className="rounded-card bg-surface p-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-bold">{chart.heading}</h2>
        <p className="text-[13px] text-muted">{chart.unit}</p>
      </div>

      {max === 0 ? (
        <p className="mt-6 text-muted">{chart.empty}</p>
      ) : (
        <div aria-hidden className="mt-6">
          <div className="flex h-48 items-end gap-1.5 sm:gap-2">
            {days.map(({ day, gross }) => (
              <div
                key={day}
                title={`${dayLabel(day)}: ${formatPLN(gross)}`}
                className="min-h-0.5 flex-1 rounded-t-md bg-accent-ui"
                style={{ height: `${Math.max(Math.round((gross * 100) / max), 0)}%` }}
              />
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
    </section>
  );
}
