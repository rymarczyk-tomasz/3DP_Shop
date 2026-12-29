import { connection } from "next/server";
import { CategoryTiles } from "@/components/shop/CategoryTiles";
import { FeaturedProducts } from "@/components/shop/FeaturedProducts";
import { Hero } from "@/components/shop/Hero";
import { HomeCards } from "@/components/shop/HomeCards";
import { JsonLd } from "@/components/shop/JsonLd";
import { ProductCard } from "@/components/shop/ProductCard";
import { homeContent } from "@/content/pl/home";
import { layoutContent } from "@/content/pl/layout";
import {
  getAllegroRating,
  getCategories,
  getFeaturedProducts,
  getHomeHero,
  getShopDetails,
} from "@/lib/catalog/cached";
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

  const [categories, featuredRecords, rating, details, hero] = await Promise.all([
    getCategories(),
    getFeaturedProducts(),
    getAllegroRating(),
    getShopDetails(),
    getHomeHero(),
  ]);
  const featured = toCatalogProducts(featuredRecords, new Date());
  const homeCategories = categories.filter(({ showOnHome }) => showOnHome);
  const filters = homeCategories.filter(({ slug }) =>
    featured.some(({ categorySlug }) => categorySlug === slug),
  );

  return (
    <div className="page-shell py-6">
      <JsonLd data={organizationJsonLd([layoutContent.footer.contact.allegroHref], details)} />
      <JsonLd data={websiteJsonLd()} />
      <Hero hero={hero} />
      <CategoryTiles categories={homeCategories} />
      <FeaturedProducts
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
