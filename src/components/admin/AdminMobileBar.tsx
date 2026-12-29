"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ThemeToggle } from "@/components/shop/ThemeToggle";
import { Dialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { Logo } from "@/components/ui/Logo";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { AdminMenu } from "./AdminMenu";

const { nav } = adminContent;

// Below lg the sidebar becomes a drawer opened from this bar.
export function AdminMobileBar({ paidOrders }: { paidOrders: number }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-admin-sidebar pt-safe lg:hidden print:hidden">
      <div className="page-shell flex h-14 items-center justify-between gap-3">
        <Dialog
          variant="drawer"
          title={nav.menuTitle}
          open={open}
          onOpenChange={setOpen}
          trigger={
            <IconButton label={nav.openMenu}>
              <Menu aria-hidden className="size-5" />
            </IconButton>
          }
        >
          <AdminMenu paidOrders={paidOrders} onNavigate={() => setOpen(false)} />
        </Dialog>
        <Link
          href={adminPaths.dashboard}
          aria-label={adminContent.homeLink}
          className="inline-flex min-h-tap items-center"
        >
          <Logo className="h-9" />
        </Link>
        <ThemeToggle />
      </div>
    </header>
  );
}
