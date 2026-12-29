import Link from "next/link";
import { filterPillStyles } from "@/components/ui/filter-pill";

type FilterLinkProps = { href: string; label: string; isActive: boolean };

// Another view of the same list. It has noindex (docs/SEO.md, section 2), so search engines need
// not follow it.
export function FilterLink({ href, label, isActive }: FilterLinkProps) {
  return (
    <Link
      href={href}
      rel="nofollow"
      aria-current={isActive ? "true" : undefined}
      className={filterPillStyles(isActive)}
    >
      {label}
    </Link>
  );
}
