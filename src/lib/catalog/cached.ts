import { unstable_cache } from "next/cache";
import {
  fetchAllegroRating,
  fetchAllProducts,
  fetchCategories,
  fetchCategoryPage,
  fetchDeliveryNotice,
  fetchFeaturedProducts,
  fetchLowestInpostPrice,
  fetchProductPage,
  fetchSitemapEntries,
} from "@/lib/catalog/queries";
import { fetchLegalDocument } from "@/lib/legal/store";
import { fetchProductReviews } from "@/lib/reviews/product-reviews";
import { fetchHomeHero } from "@/lib/settings/home-hero-store";
import { fetchShopDetails } from "@/lib/settings/shop-details-store";

// One tag is enough for a small catalogue: every panel save invalidates all of it.
export const catalogTag = "catalog";

export const cacheOptions = { tags: [catalogTag], revalidate: 300 };

export const getCategories = unstable_cache(fetchCategories, ["categories"], cacheOptions);
export const getAllProducts = unstable_cache(fetchAllProducts, ["all-products"], cacheOptions);
export const getFeaturedProducts = unstable_cache(
  fetchFeaturedProducts,
  ["featured-products"],
  cacheOptions,
);
export const getCategoryPage = unstable_cache(fetchCategoryPage, ["category-page"], cacheOptions);
export const getProductPage = unstable_cache(fetchProductPage, ["product-page"], cacheOptions);
export const getProductReviews = unstable_cache(
  fetchProductReviews,
  ["product-reviews"],
  cacheOptions,
);
export const getAllegroRating = unstable_cache(
  fetchAllegroRating,
  ["allegro-rating"],
  cacheOptions,
);
export const getDeliveryNotice = unstable_cache(
  fetchDeliveryNotice,
  ["delivery-notice"],
  cacheOptions,
);
export const getShopDetails = unstable_cache(
  // Without the arguments of the page: the cache key is made from them.
  () => fetchShopDetails(),
  ["shop-details"],
  cacheOptions,
);
export const getHomeHero = unstable_cache(() => fetchHomeHero(), ["home-hero"], cacheOptions);
export const getLegalDocument = unstable_cache(
  fetchLegalDocument,
  ["legal-document"],
  cacheOptions,
);
export const getLowestInpostPrice = unstable_cache(
  fetchLowestInpostPrice,
  ["lowest-inpost-price"],
  cacheOptions,
);
export const getSitemapEntries = unstable_cache(
  fetchSitemapEntries,
  ["sitemap-entries"],
  cacheOptions,
);
