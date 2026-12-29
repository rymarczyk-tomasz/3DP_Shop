import { adminPaths } from "@/content/pl/admin";
import { salesWindowDays } from "@/lib/admin/dashboard-stats";
import { firstValue, type SearchParams } from "@/lib/search-params";
import type { ReportPeriod } from "@/lib/types/admin-reports";
import { reportPeriodSchema } from "@/lib/validation/admin-reports";
import { addDays, lastDays, warsawDayKey } from "@/lib/warsaw-day";

// The period of the reports: ?od=2026-11-01&do=2026-11-30.

export type PeriodPreset = "week" | "days30" | "month" | "previousMonth" | "year";

export function periodPresets(now: Date): Record<PeriodPreset, ReportPeriod> {
  const today = warsawDayKey(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const previousMonthEnd = addDays(monthStart, -1);
  return {
    week: lastDays(now, 7),
    days30: lastDays(now, salesWindowDays),
    month: { from: monthStart, to: today },
    previousMonth: { from: `${previousMonthEnd.slice(0, 7)}-01`, to: previousMonthEnd },
    year: { from: `${today.slice(0, 4)}-01-01`, to: today },
  };
}

// Without a period in the address: the 30 days of the dashboard. `refused` when there was one that
// cannot be shown.
export function parseReportPeriod(
  params: SearchParams,
  now: Date,
): { period: ReportPeriod; refused: boolean } {
  const [from, to] = [firstValue(params.od), firstValue(params.do)];
  const parsed = reportPeriodSchema.safeParse({ from, to });
  if (parsed.success) return { period: parsed.data, refused: false };
  return { period: periodPresets(now).days30, refused: Boolean(from || to) };
}

export const reportsHref = ({ from, to }: ReportPeriod): string =>
  `${adminPaths.reports}?${new URLSearchParams({ od: from, do: to })}`;
