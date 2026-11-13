import type { ReactNode } from "react";
import { AuthHeader } from "@/components/shop/AuthHeader";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";

// Before 2FA is on the admin sees no panel menu, only this page.
export default function AdminSecurityLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col [--sticky-offset:calc(6rem+env(safe-area-inset-top))]">
      <SkipLink />
      <AuthHeader />
      <main id={mainContentId} tabIndex={-1} className="flex-1 pb-safe">
        {children}
      </main>
    </div>
  );
}
