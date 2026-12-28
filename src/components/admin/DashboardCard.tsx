import type { ReactNode } from "react";

type DashboardCardProps = {
  heading: string;
  // Shown next to the heading, such as the unit of a chart.
  aside?: string;
  // Shown instead of the content when there is nothing to list.
  empty?: string | false;
  children: ReactNode;
};

export function DashboardCard({ heading, aside, empty, children }: DashboardCardProps) {
  return (
    <section className="rounded-card bg-surface p-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-bold">{heading}</h2>
        {aside && <p className="text-[13px] text-muted">{aside}</p>}
      </div>
      {empty ? <p className="mt-4 text-muted">{empty}</p> : children}
    </section>
  );
}
