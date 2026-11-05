import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthHeader } from "@/components/shop/AuthHeader";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Stage 10 replaces this with the panel layout (sidebar, menu).
export default function AdminLayout({ children }: { children: ReactNode }) {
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
