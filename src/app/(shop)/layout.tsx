import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { CookieConsent } from "@/components/consent/CookieConsent";
import { Footer } from "@/components/shop/Footer";
import { Header } from "@/components/shop/Header";
import { InfoBar } from "@/components/shop/InfoBar";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";
import { readAnalyticsConfig } from "@/lib/analytics/config";
import { getCategories, getDeliveryNotice, getShopDetails } from "@/lib/catalog/cached";
import { getHasArticles } from "@/lib/guide/cached";
import { categoryNavLinks } from "@/lib/catalog/navigation";

export default async function ShopLayout({ children }: { children: ReactNode }) {
  // The build has no database, so pages that would be prerendered, such as the legal ones, are left
  // for the first request. Not awaited at run time, because it would switch off ISR for products
  // (docs/ARCHITECTURE.md, section 8).
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) {
    await connection();
  }
  const [allCategories, notice, details, hasGuide] = await Promise.all([
    getCategories(),
    getDeliveryNotice(),
    getShopDetails(),
    getHasArticles(),
  ]);
  const categories = categoryNavLinks(allCategories);
  const analytics = readAnalyticsConfig();

  return (
    <div className="relative flex min-h-dvh flex-col [--sticky-offset:calc(5rem+env(safe-area-inset-top))]">
      <SkipLink />
      {analytics && <CookieConsent config={analytics} />}
      <InfoBar {...notice} text={details.infoBarText} />
      <Header categories={categories} />
      <main id={mainContentId} tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Footer categories={categories} details={details} hasGuide={hasGuide} />
    </div>
  );
}
