"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { type FocusEvent, useEffect, useId, useRef, useState } from "react";
import { layoutContent } from "@/content/pl/layout";
import { cn } from "@/lib/cn";
import type { NavLink } from "@/lib/types/catalog";
import { drawerLinkClasses, headerLinkClasses } from "./nav-link-styles";

const variants = {
  // A panel over the page.
  header: {
    button: headerLinkClasses,
    list: "absolute top-full left-0 mt-2 max-h-[calc(100dvh-10rem)] w-max max-w-sm min-w-56 overflow-y-auto overscroll-contain rounded-card border border-border bg-surface p-2",
    link: drawerLinkClasses,
    // Before the click, so one tap elsewhere is enough.
    outsideEvent: "pointerdown",
  },
  // Part of the drawer: it pushes the links below it down.
  drawer: {
    button: cn(drawerLinkClasses, "w-full justify-between"),
    list: "ml-3 border-l border-border pl-2",
    link: drawerLinkClasses,
    // After the click. Closing earlier would move the pressed link away from under the finger.
    outsideEvent: "click",
  },
} as const;

type CategoryMenuProps = {
  links: readonly NavLink[];
  variant: keyof typeof variants;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate?: () => void;
};

// "Sklep ▾": all the categories behind one button, for a shop with more of them than fit in the
// header or the drawer. The links are in the HTML also while the list is closed. A plain list of
// links and not role="menu", so Tab moves through it and out of it.
export function CategoryMenu({
  links,
  variant,
  open,
  onOpenChange,
  onNavigate,
}: CategoryMenuProps) {
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { button, list, link: linkClasses, outsideEvent } = variants[variant];

  useEffect(() => {
    if (!open) return;

    const closeFromOutside = (event: Event) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        onOpenChange(false);
      }
    };
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onOpenChange(false);
      buttonRef.current?.focus();
    };
    document.addEventListener(outsideEvent, closeFromOutside);
    document.addEventListener("keydown", closeWithEscape);
    return () => {
      document.removeEventListener(outsideEvent, closeFromOutside);
      document.removeEventListener("keydown", closeWithEscape);
    };
  }, [open, onOpenChange, outsideEvent]);

  // The panel must not cover the page once Tab has left it.
  const closeAfterTab = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (variant === "header" && next instanceof Node && !event.currentTarget.contains(next)) {
      onOpenChange(false);
    }
  };

  return (
    <div ref={containerRef} className="relative" onBlur={closeAfterTab}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => onOpenChange(!open)}
        className={button}
      >
        {layoutContent.header.categories}
        <ChevronDown
          aria-hidden
          className={cn(
            "size-5 shrink-0 transition-transform motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      <ul id={listId} hidden={!open} className={list}>
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              onClick={() => {
                onOpenChange(false);
                onNavigate?.();
              }}
              className={linkClasses}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HeaderCategoryMenu({ links }: { links: readonly NavLink[] }) {
  const [open, setOpen] = useState(false);

  return <CategoryMenu variant="header" links={links} open={open} onOpenChange={setOpen} />;
}
