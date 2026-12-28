import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { iconButtonStyles } from "@/components/ui/IconButton";
import { adminContent } from "@/content/pl/admin";
import { cn } from "@/lib/cn";

const { pagination } = adminContent;

// Tabs and pages of an admin list. Both are plain links, so the address holds the whole state.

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
      {page > 1 && (
        <Link
          href={hrefOf(page - 1)}
          rel="prev"
          aria-label={pagination.previous}
          className={iconButtonStyles()}
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
      )}
      <span>{pagination.position(page, totalPages)}</span>
      {page < totalPages && (
        <Link
          href={hrefOf(page + 1)}
          rel="next"
          aria-label={pagination.next}
          className={iconButtonStyles()}
        >
          <ChevronRight aria-hidden className="size-5" />
        </Link>
      )}
    </nav>
  );
}
