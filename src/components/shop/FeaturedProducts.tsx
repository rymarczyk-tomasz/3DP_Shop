"use client";

import { type ReactNode, useState } from "react";
import { SectionHeading } from "@/components/ui/Heading";
import { filterPillStyles } from "@/components/ui/filter-pill";
import { homeContent } from "@/content/pl/home";
import { productGridClasses, productGridItemClasses } from "./product-grid-styles";

const { featured } = homeContent;

type FeaturedItem = { id: string; categorySlug: string; card: ReactNode };
type FeaturedFilter = { slug: string; name: string };

type FeaturedProductsProps = {
  items: readonly FeaturedItem[];
  filters: readonly FeaturedFilter[];
};

function FilterPill({
  label,
  isActive,
  onClick,
}: {
  label: string;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onClick}
      className={filterPillStyles(isActive)}
    >
      {label}
    </button>
  );
}

// Every card stays in the HTML, so without JavaScript the whole list is visible and indexable.
export function FeaturedProducts({ items, filters }: FeaturedProductsProps) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  // A category can leave the home page while its filter is on.
  const activeSlug = filters.some(({ slug }) => slug === selectedSlug) ? selectedSlug : null;

  return (
    <section aria-labelledby="featured-heading" className="mt-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <SectionHeading id="featured-heading" size="home">
          {featured.heading}
        </SectionHeading>
        {filters.length > 0 && (
          <div role="group" aria-label={featured.filterLabel} className="flex flex-wrap gap-2">
            <FilterPill
              label={featured.all}
              isActive={activeSlug === null}
              onClick={() => setSelectedSlug(null)}
            />
            {filters.map((filter) => (
              <FilterPill
                key={filter.slug}
                label={filter.name}
                isActive={activeSlug === filter.slug}
                onClick={() => setSelectedSlug(filter.slug)}
              />
            ))}
          </div>
        )}
      </div>
      <ul className={productGridClasses}>
        {items.map((item) => (
          <li
            key={item.id}
            hidden={activeSlug !== null && activeSlug !== item.categorySlug}
            className={productGridItemClasses}
          >
            {item.card}
          </li>
        ))}
      </ul>
    </section>
  );
}
