import type { Metadata } from "next";
import { Footer } from "@/components/shop/Footer";
import { Header } from "@/components/shop/Header";
import { PageHeading } from "@/components/ui/Heading";
import { devUiContent } from "@/content/pl/dev-ui";
import { categoryPath } from "@/lib/catalog/navigation";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { requireDevUi } from "../require-dev-ui";

const { menu, metaTitle } = devUiContent;

export const metadata: Metadata = {
  title: metaTitle,
  robots: { index: false, follow: false },
};

// The shop header and footer with a chosen number of categories (?kategorie=12), the first
// one very long on request (&dluga=1), so the menu can be
// checked without changing the catalogue.
export default async function DevMenuPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireDevUi();
  const { kategorie, dluga } = await searchParams;
  const count = Number(firstValue(kategorie) ?? menu.categories.length);
  const names = firstValue(dluga) ? [menu.longName, ...menu.categories] : menu.categories;
  const categories = names
    .slice(0, count)
    .map((label, index) => ({ label, href: categoryPath(`podglad-${index + 1}`) }));

  return (
    <div className="flex min-h-dvh flex-col">
      <Header categories={categories} />
      <main className="page-shell min-h-dvh flex-1 py-6">
        <PageHeading>{menu.heading}</PageHeading>
      </main>
      <Footer categories={categories} details={menu.shopDetails} hasGuide={false} />
    </div>
  );
}
