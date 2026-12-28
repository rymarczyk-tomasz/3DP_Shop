import type { ReactNode } from "react";
import { AuthHeader } from "@/components/shop/AuthHeader";
import { FocusedLayout } from "@/components/shop/FocusedLayout";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <FocusedLayout
      header={<AuthHeader />}
      className="[--sticky-offset:calc(6rem+env(safe-area-inset-top))] lg:[--sticky-offset:calc(7rem+env(safe-area-inset-top))]"
    >
      {children}
    </FocusedLayout>
  );
}
