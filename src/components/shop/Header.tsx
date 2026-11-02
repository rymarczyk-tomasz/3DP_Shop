import { Search } from "lucide-react";
import Link from "next/link";
import { IconLink } from "@/components/ui/IconButton";
import { Logo } from "@/components/ui/Logo";
import { layoutContent } from "@/content/pl/layout";
import { AccountLink } from "./AccountLink";
import { CartButton } from "./CartButton";
import { MobileMenu } from "./MobileMenu";
import { ThemeToggle } from "./ThemeToggle";

const { header } = layoutContent;

export function Header() {
  return (
    <header className="border-b border-border">
      <div className="page-shell grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-2 lg:flex lg:gap-4">
        <div className="lg:hidden">
          <MobileMenu />
        </div>
        <Link href="/" aria-label={header.homeLink} className="shrink-0 p-2 lg:pl-0">
          <Logo className="h-12 lg:h-16" />
        </Link>
        <nav aria-label={header.navLabel} className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex items-center gap-1">
            {header.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-tap items-center rounded-full px-3 font-semibold whitespace-nowrap hover:bg-surface xl:px-4"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center justify-end gap-2">
          <div className="hidden items-center gap-2 lg:flex">
            <IconLink href="/szukaj" label={header.search}>
              <Search aria-hidden className="size-5" />
            </IconLink>
            <AccountLink />
          </div>
          <ThemeToggle />
          <CartButton />
        </div>
      </div>
    </header>
  );
}
