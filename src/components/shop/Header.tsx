import { Search } from "lucide-react";
import Link from "next/link";
import { IconLink } from "@/components/ui/IconButton";
import { Logo } from "@/components/ui/Logo";
import { layoutContent } from "@/content/pl/layout";
import { fitsInHeader } from "@/lib/catalog/navigation";
import type { NavLink } from "@/lib/types/catalog";
import { AccountLink } from "./AccountLink";
import { CartButton } from "./CartButton";
import { HeaderCategoryMenu } from "./CategoryMenu";
import { MobileMenu } from "./MobileMenu";
import { headerLinkClasses } from "./nav-link-styles";
import { StickyHeaderFrame } from "./StickyHeaderFrame";
import { ThemeToggle } from "./ThemeToggle";

const { header } = layoutContent;

// The categories are links in the row, or "Sklep ▾" when there are too many of them for it.
export function Header({ categories }: { categories: readonly NavLink[] }) {
  const showCategories = fitsInHeader(categories);
  const links = [...(showCategories ? categories : []), header.allProducts, header.customOrder];

  return (
    <StickyHeaderFrame>
      <div className="page-shell grid h-full grid-cols-[1fr_auto_1fr] items-center gap-2 xl:flex xl:gap-4">
        <div className="xl:hidden">
          <MobileMenu categories={categories} />
        </div>
        <Link
          href="/"
          aria-label={header.homeLink}
          className="flex min-h-tap shrink-0 items-center px-2 xl:pl-0"
        >
          <Logo className="h-12 transition-[height] duration-200 group-data-[compact=true]/header:h-9 motion-reduce:transition-none xl:h-16 xl:group-data-[compact=true]/header:h-10" />
        </Link>
        <nav aria-label={header.navLabel} className="hidden min-w-0 flex-1 xl:block">
          <ul className="flex items-center">
            {!showCategories && (
              <li>
                <HeaderCategoryMenu links={categories} />
              </li>
            )}
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={headerLinkClasses}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center justify-end gap-2">
          <div className="hidden items-center gap-2 xl:flex">
            <IconLink href="/szukaj" label={header.search}>
              <Search aria-hidden className="size-5" />
            </IconLink>
            <AccountLink />
          </div>
          <ThemeToggle />
          <CartButton />
        </div>
      </div>
    </StickyHeaderFrame>
  );
}
