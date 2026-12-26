"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { adminContent, adminPaths, type AdminNavItem } from "@/content/pl/admin";
import { cn } from "@/lib/cn";

const { nav } = adminContent;

const itemClasses = "flex min-h-tap items-center justify-between gap-3 rounded-field px-3";

function PaidOrdersBadge({ count }: { count: number }) {
  return (
    <span
      aria-label={nav.paidOrders(count)}
      className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-[13px] font-bold text-on-accent"
    >
      {count}
    </span>
  );
}

type AdminMenuProps = { paidOrders: number; onNavigate?: () => void };

// The menu of the panel, shared by the sidebar and the drawer on a phone.
export function AdminMenu({ paidOrders, onNavigate }: AdminMenuProps) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === adminPaths.dashboard ? pathname === href : pathname.startsWith(href);

  const renderItem = (item: AdminNavItem) => {
    const badge = item.showsPaidOrders && paidOrders > 0 && <PaidOrdersBadge count={paidOrders} />;
    if (!item.ready) {
      return (
        <span aria-disabled="true" className={cn(itemClasses, "text-muted")}>
          <span>
            {item.label} <span className="text-[13px]">({nav.soon})</span>
          </span>
          {badge}
        </span>
      );
    }
    const active = isActive(item.href);
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          itemClasses,
          "font-semibold",
          active ? "bg-accent-soft text-accent-soft-text" : "hover:bg-surface-2",
        )}
      >
        {item.label}
        {badge}
      </Link>
    );
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      <nav aria-label={nav.label}>
        <ul className="flex flex-col gap-1">
          {nav.items.map((item) => (
            <li key={item.href}>{renderItem(item)}</li>
          ))}
        </ul>
      </nav>
      <div className="mt-auto flex flex-col gap-1 border-t border-border pt-4">
        <a
          href="/"
          target="_blank"
          rel="noopener"
          className={cn(itemClasses, "justify-start font-semibold text-muted hover:bg-surface-2")}
        >
          <ArrowUpRight aria-hidden className="size-5" />
          {nav.shopPreview}
        </a>
        <SignOutButton
          variant="ghost"
          className="w-full justify-start rounded-field px-3! font-semibold"
        />
      </div>
    </div>
  );
}
