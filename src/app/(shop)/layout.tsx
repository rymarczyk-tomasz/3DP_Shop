import type { ReactNode } from "react";
import { Footer } from "@/components/shop/Footer";
import { Header } from "@/components/shop/Header";
import { InfoBar } from "@/components/shop/InfoBar";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";

export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col [--sticky-offset:calc(5rem+env(safe-area-inset-top))]">
      <SkipLink />
      <InfoBar />
      <Header />
      <main id={mainContentId} tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Footer />
    </div>
  );
}
