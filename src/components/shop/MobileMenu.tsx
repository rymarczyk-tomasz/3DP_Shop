"use client";

import { LogOut, Menu, Search, User } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { iconButtonStyles } from "@/components/ui/IconButton";
import { authContent } from "@/content/pl/auth";
import { layoutContent } from "@/content/pl/layout";
import { authClient } from "@/lib/auth/client";

const { header } = layoutContent;

const linkClasses =
  "flex min-h-tap items-center gap-3 rounded-field px-3 font-semibold hover:bg-surface-2";

// Like AccountLink, the session is read in the browser, so the shop layout stays static.
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { data } = authClient.useSession();
  const signedIn = Boolean(data?.user);
  const close = () => setOpen(false);

  async function signOut() {
    setSigningOut(true);
    await authClient.signOut();
    window.location.replace("/");
  }

  return (
    <Dialog
      variant="drawer"
      title={header.menuTitle}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" aria-label={header.openMenu} className={iconButtonStyles()}>
          <Menu aria-hidden className="size-5" />
        </button>
      }
    >
      <nav aria-label={header.navLabel}>
        <ul className="flex flex-col gap-1">
          {header.links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} onClick={close} className={linkClasses}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-4 flex flex-col gap-1 border-t border-border pt-4">
        <Link href="/szukaj" onClick={close} className={linkClasses}>
          <Search aria-hidden className="size-5" />
          {header.search}
        </Link>
        {signedIn ? (
          <>
            <Link href="/konto" onClick={close} className={linkClasses}>
              <User aria-hidden className="size-5" />
              {authContent.header.account}
            </Link>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className={`${linkClasses} w-full text-left disabled:opacity-50`}
            >
              <LogOut aria-hidden className="size-5" />
              {authContent.account.signOut}
            </button>
          </>
        ) : (
          <Link href="/logowanie" onClick={close} className={linkClasses}>
            <User aria-hidden className="size-5" />
            {header.login}
          </Link>
        )}
      </div>
    </Dialog>
  );
}
