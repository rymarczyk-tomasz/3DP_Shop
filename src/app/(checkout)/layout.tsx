import { connection } from "next/server";
import type { ReactNode } from "react";
import { CheckoutHeader } from "@/components/shop/CheckoutHeader";
import { FocusedLayout } from "@/components/shop/FocusedLayout";

export default async function CheckoutLayout({ children }: { children: ReactNode }) {
  // Rendered per request: the scripts carry the nonce of its policy (src/proxy.ts).
  await connection();
  return (
    <FocusedLayout
      header={<CheckoutHeader />}
      className="[--sticky-offset:calc(10rem+env(safe-area-inset-top))] lg:[--sticky-offset:calc(7rem+env(safe-area-inset-top))]"
    >
      {children}
    </FocusedLayout>
  );
}
