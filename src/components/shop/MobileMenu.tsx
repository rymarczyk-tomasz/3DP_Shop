"use client";

import { LogOut, Menu, Search, User } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { authContent } from "@/content/pl/auth";
import { layoutContent } from "@/content/pl/layout";
import { fitsInDrawer } from "@/lib/catalog/navigation";
import type { NavLink } from "@/lib/types/catalog";
import { useSignedIn, useSignOut } from "@/lib/auth/use-session-state";
import { CategoryMenu } from "./CategoryMenu";
import { drawerLinkClasses } from "./nav-link-styles";

const { header } = layoutContent;

// Like AccountLink, the session is read in the browser, so the shop layout stays static.
export function MobileMenu({ categories }: { categories: readonly NavLink[] }) {
  const [open, setOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const showCategories = fitsInDrawer(categories);
  const links = [...(showCategories ? categories : []), header.allProducts, header.customOrder];
  const signedIn = useSignedIn();
  const { pending: signingOut, signOut } = useSignOut();
  const changeOpen = (isOpen: boolean) => {
    setOpen(isOpen);
    setCategoriesOpen(false);
  };
  const close = () => changeOpen(false);

  return (
    <Dialog
      variant="drawer"
      title={header.menuTitle}
      open={open}
      onOpenChange={changeOpen}
      onEscapeKeyDown={(event) => {
        // The first Escape closes the list of categories, the next one the drawer.
        if (categoriesOpen) event.preventDefault();
      }}
      trigger={
        <IconButton label={header.openMenu}>
          <Menu aria-hidden className="size-5" />
        </IconButton>
      }
    >
      <nav aria-label={header.navLabel}>
        <ul className="flex flex-col gap-1">
          {!showCategories && (
            <li>
              <CategoryMenu
                variant="drawer"
                links={categories}
                open={categoriesOpen}
                onOpenChange={setCategoriesOpen}
                onNavigate={close}
              />
            </li>
          )}
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} onClick={close} className={drawerLinkClasses}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-4 flex flex-col gap-1 border-t border-border pt-4">
        <Link href="/szukaj" onClick={close} className={drawerLinkClasses}>
          <Search aria-hidden className="size-5" />
          {header.search}
        </Link>
        {signedIn ? (
          <>
            <Link href="/konto" onClick={close} className={drawerLinkClasses}>
              <User aria-hidden className="size-5" />
              {authContent.header.account}
            </Link>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className={`${drawerLinkClasses} w-full text-left disabled:opacity-50`}
            >
              <LogOut aria-hidden className="size-5" />
              {authContent.account.signOut}
            </button>
          </>
        ) : (
          <Link href="/logowanie" onClick={close} className={drawerLinkClasses}>
            <User aria-hidden className="size-5" />
            {header.login}
          </Link>
        )}
      </div>
    </Dialog>
  );
}
