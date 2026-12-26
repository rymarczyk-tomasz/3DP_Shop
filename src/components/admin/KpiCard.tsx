import Link from "next/link";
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
  // Makes the whole card a link, for example to the orders it counts.
  href?: string;
};

export function KpiCard({ label, value, hint, tone = "text", href }: KpiCardProps) {
  const content = (
    <>
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className={cn("mt-2 font-display text-4xl leading-none", toneClasses[tone])}>{value}</p>
      {hint && <p className="mt-3 text-[13px] text-muted">{hint}</p>}
    </>
  );
  const classes = "rounded-card bg-surface p-5";
  return href ? (
    <Link href={href} className={cn(classes, "block hover:bg-surface-2")}>
      {content}
    </Link>
  ) : (
    <div className={classes}>{content}</div>
  );
}
