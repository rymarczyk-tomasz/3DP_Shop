import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { iconButtonStyles } from "@/components/ui/IconButton";
import { catalogContent } from "@/content/pl/catalog";
import { cn } from "@/lib/cn";

const { pagination } = catalogContent;

type PaginationProps = {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
};

export function Pagination({ page, totalPages, hrefFor }: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const pages = Array.from({ length: totalPages }, (_, index) => index + 1);

  return (
    <nav aria-label={pagination.label} className="mt-8">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {page > 1 && (
          <li>
            <Link
              href={hrefFor(page - 1)}
              rel="prev"
              aria-label={pagination.previous}
              className={iconButtonStyles()}
            >
              <ChevronLeft aria-hidden className="size-5" />
            </Link>
          </li>
        )}
        {pages.map((number) => (
          <li key={number}>
            <Link
              href={hrefFor(number)}
              aria-label={pagination.page(number)}
              aria-current={number === page ? "page" : undefined}
              className={cn(
                "inline-flex size-tap items-center justify-center rounded-full font-semibold",
                number === page ? "bg-accent text-on-accent" : "bg-surface text-text",
              )}
            >
              {number}
            </Link>
          </li>
        ))}
        {page < totalPages && (
          <li>
            <Link
              href={hrefFor(page + 1)}
              rel="next"
              aria-label={pagination.next}
              className={iconButtonStyles()}
            >
              <ChevronRight aria-hidden className="size-5" />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
