import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { filterPillStyles } from "@/components/ui/filter-pill";
import { Input } from "@/components/ui/Input";
import { adminPaths } from "@/content/pl/admin";
import { adminReportsContent } from "@/content/pl/admin-reports";
import { periodPresets, reportsHref, type PeriodPreset } from "@/lib/admin/report-paths";
import type { ReportPeriod } from "@/lib/types/admin-reports";
import { warsawDayKey } from "@/lib/warsaw-day";

const { period: content } = adminReportsContent;

// Plain links and a plain form, so the address holds the period.
export function PeriodPicker({ period, now }: { period: ReportPeriod; now: Date }) {
  const today = warsawDayKey(now);
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
      <nav aria-label={content.label}>
        <ul className="flex flex-wrap gap-2">
          {Object.entries(periodPresets(now)).map(([preset, days]) => {
            const active = days.from === period.from && days.to === period.to;
            return (
              <li key={preset}>
                <Link
                  href={reportsHref(days)}
                  aria-current={active ? "page" : undefined}
                  className={filterPillStyles(active)}
                >
                  {content.presets[preset as PeriodPreset]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <form
        // The fields follow a click on one of the links.
        key={reportsHref(period)}
        action={adminPaths.reports}
        aria-label={content.label}
        className="grid grid-cols-2 items-end gap-3 sm:flex"
      >
        <Input
          label={content.from}
          type="date"
          name="od"
          required
          max={today}
          defaultValue={period.from}
        />
        <Input
          label={content.to}
          type="date"
          name="do"
          required
          max={today}
          defaultValue={period.to}
        />
        <Button type="submit" variant="secondary" className="col-span-2">
          {content.submit}
        </Button>
      </form>
    </div>
  );
}
