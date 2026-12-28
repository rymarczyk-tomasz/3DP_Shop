import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Building blocks of a details card: one order (screen 21) or one return request.

export function PageHeading({ children }: { children: ReactNode }) {
  return <h1 className="font-display text-[32px] uppercase md:text-[44px]">{children}</h1>;
}

export function DetailsCard({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle: string;
  badge: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="flex min-w-0 flex-col gap-5 rounded-card bg-surface p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">{title}</h1>
          <p className="text-muted">{subtitle}</p>
        </div>
        {badge}
      </header>
      {children}
    </article>
  );
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[13px] font-semibold tracking-widest text-muted uppercase">{children}</h2>
  );
}

export function Tile({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-option bg-admin-bg p-4 wrap-anywhere">
      <h2 className="text-[13px] font-semibold text-muted">{heading}</h2>
      <div className="mt-1 text-muted">{children}</div>
    </section>
  );
}

export function Strong({ children }: { children: ReactNode }) {
  return <p className="font-semibold text-text">{children}</p>;
}

// A link among text that is still 44 px high.
export function textLinkStyles(className?: string) {
  return cn(
    "inline-flex min-h-tap max-w-full items-center gap-1 text-accent-text underline underline-offset-4",
    className,
  );
}
