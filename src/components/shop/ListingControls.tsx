import { FilterLink } from "@/components/shop/FilterLink";
import { catalogContent } from "@/content/pl/catalog";
import { catalogSorts, type CatalogSort } from "@/lib/catalog/listing";

const { listing } = catalogContent;

type ListingControlsProps = {
  sort: CatalogSort;
  readyOnly: boolean;
  hrefFor: (view: { sort: CatalogSort; readyOnly: boolean }) => string;
};

// Plain links, so sorting works without JavaScript.
export function ListingControls({ sort, readyOnly, hrefFor }: ListingControlsProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <ul aria-label={listing.sortLabel} className="flex flex-wrap gap-2">
        {catalogSorts.map((option) => (
          <li key={option}>
            <FilterLink
              href={hrefFor({ sort: option, readyOnly })}
              label={listing.sortLabels[option]}
              isActive={option === sort}
            />
          </li>
        ))}
      </ul>
      <FilterLink
        href={hrefFor({ sort, readyOnly: !readyOnly })}
        label={listing.readyOnly}
        isActive={readyOnly}
      />
    </div>
  );
}
