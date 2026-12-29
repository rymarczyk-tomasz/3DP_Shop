import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { JsonLd } from "@/components/shop/JsonLd";
import { catalogContent } from "@/content/pl/catalog";
import { breadcrumbJsonLd } from "@/lib/seo/json-ld";

const { breadcrumbs } = catalogContent;

export type BreadcrumbItem = { name: string; path: string };

// The way to a page below the home page, for people and as structured data. `items` ends with the
// page itself.
export function Breadcrumbs({ items: below }: { items: readonly BreadcrumbItem[] }) {
  const items = [{ name: breadcrumbs.home, path: "/" }, ...below];
  return (
    <nav aria-label={breadcrumbs.label} className="mb-4 text-sm text-muted print:hidden">
      <JsonLd data={breadcrumbJsonLd(items)} />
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
