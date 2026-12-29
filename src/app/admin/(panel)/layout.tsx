import type { ReactNode } from "react";
import { AdminMobileBar } from "@/components/admin/AdminMobileBar";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";
import { adminPaths } from "@/content/pl/admin";
import { countPaidOrders } from "@/lib/admin/dashboard";
import { requireAdmin } from "@/lib/auth/session";

// docs/DESIGN.md, section 7. The layout checks the admin before it reads the counter; every
// page and action checks again.
export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  await requireAdmin(adminPaths.dashboard);
  const paidOrders = await countPaidOrders();

  return (
    <div className="min-h-dvh bg-admin-bg text-[15px] [--sticky-offset:calc(3.5rem+env(safe-area-inset-top))] lg:pl-60 lg:[--sticky-offset:0px] print:bg-transparent print:pl-0">
      <SkipLink />
      <AdminSidebar paidOrders={paidOrders} />
      <AdminMobileBar paidOrders={paidOrders} />
      <main
        id={mainContentId}
        tabIndex={-1}
        className="page-shell pt-6 pb-[max(2rem,env(safe-area-inset-bottom))] lg:pt-8"
      >
        {children}
      </main>
    </div>
  );
}
