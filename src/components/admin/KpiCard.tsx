import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const toneClasses = {
  text: "text-text",
  accent: "text-accent-text",
  info: "text-info",
};

type KpiCardProps = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: keyof typeof toneClasses;
};

export function KpiCard({ label, value, hint, tone = "text" }: KpiCardProps) {
  return (
    <div className="rounded-card bg-surface p-5">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className={cn("mt-2 font-display text-4xl leading-none", toneClasses[tone])}>{value}</p>
      {hint && <p className="mt-3 text-[13px] text-muted">{hint}</p>}
    </div>
  );
}
