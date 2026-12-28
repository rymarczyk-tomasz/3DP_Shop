import Link from "next/link";
import type { ReactNode } from "react";
import { PageArrow } from "@/components/ui/PageArrow";
import { adminContent } from "@/content/pl/admin";
import { cn } from "@/lib/cn";

const { pagination } = adminContent;

// The card, tabs and pages of an admin list. Tabs and pages are plain links, so the address holds the whole state.

export function ListCard({ children }: { children: ReactNode }) {
  return <div className="rounded-card bg-surface p-3 sm:p-5">{children}</div>;
}

export type FilterTab = { label: string; count: number; href: string; active: boolean };

export function FilterTabs({ label, tabs }: { label: string; tabs: readonly FilterTab[] }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <li key={tab.label}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-tap items-center gap-1.5 rounded-full px-4 text-sm font-bold",
                tab.active ? "bg-accent text-on-accent" : "bg-surface hover:bg-surface-2",
              )}
            >
              {tab.label} <span className={tab.active ? undefined : "text-muted"}>{tab.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

type PaginationProps = {
  label: string;
  page: number;
  totalPages: number;
  hrefOf: (page: number) => string;
};

export function Pagination({ label, page, totalPages, hrefOf }: PaginationProps) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={label} className="mt-4 flex items-center justify-center gap-4">
      {page > 1 && <PageArrow rel="prev" href={hrefOf(page - 1)} label={pagination.previous} />}
      <span>{pagination.position(page, totalPages)}</span>
      {page < totalPages && (
        <PageArrow rel="next" href={hrefOf(page + 1)} label={pagination.next} />
      )}
    </nav>
  );
}
