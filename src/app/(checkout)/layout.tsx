import type { ReactNode } from "react";
import { CheckoutHeader } from "@/components/shop/CheckoutHeader";
import { FocusedLayout } from "@/components/shop/FocusedLayout";

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <FocusedLayout
      header={<CheckoutHeader />}
      className="[--sticky-offset:calc(10rem+env(safe-area-inset-top))] lg:[--sticky-offset:calc(7rem+env(safe-area-inset-top))]"
    >
      {children}
    </FocusedLayout>
  );
}
