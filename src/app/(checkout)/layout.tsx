import type { ReactNode } from "react";
import { CheckoutHeader } from "@/components/shop/CheckoutHeader";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <CheckoutHeader />
      <main id={mainContentId} tabIndex={-1} className="flex-1 pb-safe">
        {children}
      </main>
    </div>
  );
}
