import Link from "next/link";
import { CoverImage } from "@/components/ui/CoverImage";
import { homeContent } from "@/content/pl/home";
import { categoryPath } from "@/lib/catalog/navigation";
import type { CategorySummary } from "@/lib/types/catalog";

export function CategoryTiles({ categories }: { categories: readonly CategorySummary[] }) {
  if (categories.length === 0) {
    return null;
  }

  return (
    <nav aria-label={homeContent.categoriesLabel} className="mt-6">
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {categories.map((category) => (
          <li key={category.slug}>
            <Link
              href={categoryPath(category.slug)}
              className="flex h-full min-h-tap items-center gap-4 rounded-card bg-surface p-4 hover:bg-surface-2"
            >
              <span className="relative hidden size-[68px] shrink-0 overflow-hidden rounded-media bg-surface-2 sm:block">
                <CoverImage
                  image={category.imageUrl ? { url: category.imageUrl, alt: "" } : null}
                  sizes="68px"
                />
              </span>
              <span>
                <span className="block text-lg font-bold">{category.name}</span>
                {category.tileSubtitle && (
                  <span className="hidden text-sm text-muted sm:block">
                    {category.tileSubtitle}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
