"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { accountContent } from "@/content/pl/account";
import { cn } from "@/lib/cn";

const { nav } = accountContent;

// The side menu of the account (screen 11). Below lg it becomes a row of pills that scrolls
// sideways, so the content starts right under it on a phone.
export function AccountNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/konto" ? pathname === "/konto" : pathname.startsWith(href);

  return (
    <nav
      aria-label={nav.label}
      className="min-w-0 rounded-card bg-surface p-3 lg:sticky lg:top-[calc(var(--sticky-offset)+1rem)] lg:p-4"
    >
      <p className="hidden px-3 pt-2 pb-3 text-[13px] font-semibold tracking-widest text-muted uppercase lg:block">
        {nav.heading}
      </p>
      <ul className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:p-0">
        {nav.items.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href} className="shrink-0 snap-start">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-tap items-center rounded-full px-4 font-semibold whitespace-nowrap lg:rounded-option",
                  active
                    ? "bg-accent text-on-accent lg:bg-accent-soft lg:text-accent-soft-text"
                    : "border border-border-strong hover:bg-surface-2 lg:border-0",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
        {isAdmin && (
          <li className="shrink-0 snap-start">
            <Link
              href="/admin"
              className="flex min-h-tap items-center rounded-full border border-border-strong px-4 font-semibold whitespace-nowrap hover:bg-surface-2 lg:rounded-option lg:border-0"
            >
              {nav.adminLink}
            </Link>
          </li>
        )}
      </ul>
      <div className="mt-3 hidden border-t border-border pt-3 lg:block">
        <SignOutButton variant="ghost" className="w-full justify-start px-4 text-muted" />
      </div>
    </nav>
  );
}
