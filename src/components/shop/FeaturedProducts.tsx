"use client";

import { type ReactNode, useState } from "react";
import { cn } from "@/lib/cn";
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
      className={cn(
        "min-h-tap rounded-full px-4 text-sm font-semibold",
        isActive ? "bg-accent text-on-accent" : "border border-border-strong text-text",
      )}
    >
      {label}
    </button>
  );
}

// Every card stays in the HTML, so without JavaScript the whole list is visible and indexable.
export function FeaturedProducts({ items, filters }: FeaturedProductsProps) {
  const [activeSlug, setActiveSlug] = useState<string | null>(null);

  return (
    <section aria-labelledby="featured-heading" className="mt-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h2
          id="featured-heading"
          className="font-display text-[28px] uppercase md:text-[44px] md:leading-none"
        >
          {featured.heading}
        </h2>
        <div role="group" aria-label={featured.filterLabel} className="flex flex-wrap gap-2">
          <FilterPill
            label={featured.all}
            isActive={activeSlug === null}
            onClick={() => setActiveSlug(null)}
          />
          {filters.map((filter) => (
            <FilterPill
              key={filter.slug}
              label={filter.name}
              isActive={activeSlug === filter.slug}
              onClick={() => setActiveSlug(filter.slug)}
            />
          ))}
        </div>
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
