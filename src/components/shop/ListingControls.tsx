import Link from "next/link";
import { catalogContent } from "@/content/pl/catalog";
import { cn } from "@/lib/cn";
import { catalogSorts, type CatalogSort, defaultCatalogSort } from "@/lib/catalog/listing";

const { listing } = catalogContent;

type ListingControlsProps = {
  sort: CatalogSort;
  readyOnly: boolean;
  hrefFor: (view: { sort: CatalogSort; readyOnly: boolean }) => string;
};

function ControlPill({
  href,
  label,
  isActive,
}: {
  href: string;
  label: string;
  isActive: boolean;
}) {
  return (
    <Link
      href={href}
      rel="nofollow"
      aria-current={isActive ? "true" : undefined}
      className={cn(
        "inline-flex min-h-tap items-center rounded-full px-4 text-sm font-semibold",
        isActive ? "bg-accent text-on-accent" : "border border-border-strong text-text",
      )}
    >
      {label}
    </Link>
  );
}

// Plain links, so sorting works without JavaScript.
export function ListingControls({ sort, readyOnly, hrefFor }: ListingControlsProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <ul aria-label={listing.sortLabel} className="flex flex-wrap gap-2">
        {catalogSorts.map((option) => (
          <li key={option}>
            <ControlPill
              href={hrefFor({ sort: option, readyOnly })}
              label={listing.sortLabels[option]}
              isActive={option === sort}
            />
          </li>
        ))}
      </ul>
      <ControlPill
        href={hrefFor({ sort, readyOnly: !readyOnly })}
        label={listing.readyOnly}
        isActive={readyOnly}
      />
    </div>
  );
}

export function isDefaultListingView(sort: CatalogSort, readyOnly: boolean): boolean {
  return sort === defaultCatalogSort && !readyOnly;
}
