import type { ReactNode } from "react";
import { Footer } from "@/components/shop/Footer";
import { Header } from "@/components/shop/Header";
import { InfoBar } from "@/components/shop/InfoBar";
import { mainContentId, SkipLink } from "@/components/shop/SkipLink";
import { getCategories, getDeliveryNotice, getShopDetails } from "@/lib/catalog/cached";
import { categoryNavLinks } from "@/lib/catalog/navigation";
import { getHasArticles } from "@/lib/guide/cached";

type ShopFrameProps = {
  // Before the bar above the header, for example the question about cookies.
  before?: ReactNode;
  children: ReactNode;
};

// The header, the menu and the footer around every page that looks like the shop.
export async function ShopFrame({ before, children }: ShopFrameProps) {
  const [allCategories, notice, details, hasGuide] = await Promise.all([
    getCategories(),
    getDeliveryNotice(),
    getShopDetails(),
    getHasArticles(),
  ]);
  const categories = categoryNavLinks(allCategories);

  return (
    <div className="relative flex min-h-dvh flex-col [--sticky-offset:calc(5rem+env(safe-area-inset-top))]">
      <SkipLink />
      {before}
      <InfoBar {...notice} text={details.infoBarText} />
      <Header categories={categories} />
      <main id={mainContentId} tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Footer categories={categories} details={details} hasGuide={hasGuide} />
    </div>
  );
}
