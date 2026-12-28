import Link from "next/link";
import { PageArrow } from "@/components/ui/PageArrow";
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
            <PageArrow rel="prev" href={hrefFor(page - 1)} label={pagination.previous} />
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
            <PageArrow rel="next" href={hrefFor(page + 1)} label={pagination.next} />
          </li>
        )}
      </ul>
    </nav>
  );
}
