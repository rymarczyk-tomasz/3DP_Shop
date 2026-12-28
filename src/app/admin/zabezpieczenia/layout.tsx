import type { ReactNode } from "react";
import { AuthHeader } from "@/components/shop/AuthHeader";
import { FocusedLayout } from "@/components/shop/FocusedLayout";

// Before 2FA is on the admin sees no panel menu, only this page.
export default function AdminSecurityLayout({ children }: { children: ReactNode }) {
  return (
    <FocusedLayout
      header={<AuthHeader />}
      className="[--sticky-offset:calc(6rem+env(safe-area-inset-top))]"
    >
      {children}
    </FocusedLayout>
  );
}
