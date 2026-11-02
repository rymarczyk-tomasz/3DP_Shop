import type { ReactNode } from "react";
import { AuthHeader } from "@/components/shop/AuthHeader";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col [--sticky-offset:calc(6rem+env(safe-area-inset-top))] lg:[--sticky-offset:calc(7rem+env(safe-area-inset-top))]">
      <SkipLink />
      <AuthHeader />
      <main id={mainContentId} tabIndex={-1} className="flex-1 pb-safe">
        {children}
      </main>
    </div>
  );
}
