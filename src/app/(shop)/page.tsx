import { connection } from "next/server";
import { CategoryTiles } from "@/components/shop/CategoryTiles";
import { FeaturedProducts } from "@/components/shop/FeaturedProducts";
import { Hero } from "@/components/shop/Hero";
import { HomeCards } from "@/components/shop/HomeCards";
import { JsonLd } from "@/components/shop/JsonLd";
import { ProductCard } from "@/components/shop/ProductCard";
import { productGridClasses } from "@/components/shop/ProductGrid";
import { homeContent } from "@/content/pl/home";
import { layoutContent } from "@/content/pl/layout";
import { getAllegroRating, getCategories, getFeaturedProducts } from "@/lib/catalog/cached";
import { toCatalogProducts } from "@/lib/catalog/product-view";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const metadata = buildPageMetadata({
  title: homeContent.metaTitle,
  description: homeContent.metaDescription,
  path: "/",
});

export default async function HomePage() {
  // Rendered per request, so the build needs no database (docs/ARCHITECTURE.md, section 8).
  await connection();

  const [categories, featuredRecords, rating] = await Promise.all([
    getCategories(),
    getFeaturedProducts(),
    getAllegroRating(),
  ]);
  const featured = toCatalogProducts(featuredRecords, new Date());
  const filters = categories.filter(({ slug }) =>
    featured.some(({ categorySlug }) => categorySlug === slug),
  );

  return (
    <div className="page-shell py-6">
      <JsonLd data={organizationJsonLd([layoutContent.footer.contact.allegroHref])} />
      <JsonLd data={websiteJsonLd()} />
      <Hero />
      <CategoryTiles categories={categories} />
      <FeaturedProducts
        gridClassName={productGridClasses}
        filters={filters}
        items={featured.map((product) => ({
          id: product.id,
          categorySlug: product.categorySlug,
          card: <ProductCard product={product} />,
        }))}
      />
      <HomeCards rating={rating} />
    </div>
  );
}
