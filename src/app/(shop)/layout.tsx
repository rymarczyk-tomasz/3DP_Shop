import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { CookieConsent } from "@/components/consent/CookieConsent";
import { ShopFrame } from "@/components/shop/ShopFrame";
import { readAnalyticsConfig } from "@/lib/analytics/config";

export default async function ShopLayout({ children }: { children: ReactNode }) {
  // The build has no database, so pages that would be prerendered, such as the legal ones, are left
  // for the first request. Not awaited at run time, because it would switch off ISR for products
  // (docs/ARCHITECTURE.md, section 8).
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) {
    await connection();
  }
  const analytics = readAnalyticsConfig();
  return (
    <ShopFrame before={analytics && <CookieConsent config={analytics} />}>{children}</ShopFrame>
  );
}
