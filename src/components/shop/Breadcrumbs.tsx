import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { catalogContent } from "@/content/pl/catalog";

export type BreadcrumbItem = { name: string; path: string };

export function Breadcrumbs({ items }: { items: readonly BreadcrumbItem[] }) {
  return (
    <nav aria-label={catalogContent.breadcrumbs.label} className="mb-4 text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-x-1">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          return (
            <li key={item.path} className="flex items-center gap-x-1">
              {index > 0 && <ChevronRight aria-hidden className="size-4" />}
              {isCurrent ? (
                <span aria-current="page">{item.name}</span>
              ) : (
                <Link href={item.path} className="inline-flex min-h-tap items-center underline">
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
