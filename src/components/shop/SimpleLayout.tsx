import type { ReactNode } from "react";
import { AuthHeader } from "./AuthHeader";
import { FocusedLayout } from "./FocusedLayout";

// The logo and the way back to the shop: signing in, the 2FA setup and the error pages.
export function SimpleLayout({ children }: { children: ReactNode }) {
  return (
    <FocusedLayout
      header={<AuthHeader />}
      className="[--sticky-offset:calc(6rem+env(safe-area-inset-top))] lg:[--sticky-offset:calc(7rem+env(safe-area-inset-top))]"
    >
      {children}
    </FocusedLayout>
  );
}
