import Link from "next/link";
import { ThemeToggle } from "@/components/shop/ThemeToggle";
import { Logo } from "@/components/ui/Logo";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { AdminMenu } from "./AdminMenu";

// Screen 20: 240 px, logo 56 px, the full menu. Shown from lg; below it AdminMobileBar takes over.
export function AdminSidebar({ paidOrders }: { paidOrders: number }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 overflow-y-auto border-r border-border bg-admin-sidebar px-3.5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:flex print:hidden">
      <div className="flex items-start justify-between gap-2 px-2.5">
        <div>
          <Link href={adminPaths.dashboard} aria-label={adminContent.homeLink} className="block">
            <Logo className="h-14" />
          </Link>
          <p className="mt-2 text-[13px] font-semibold tracking-widest text-muted uppercase">
            {adminContent.panelLabel}
          </p>
        </div>
        <ThemeToggle />
      </div>
      <AdminMenu paidOrders={paidOrders} />
    </aside>
  );
}
