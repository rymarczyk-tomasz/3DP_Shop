import type { Metadata } from "next";
import { ProductListing } from "@/components/shop/ProductListing";
import { catalogContent } from "@/content/pl/catalog";
import { getAllProducts } from "@/lib/catalog/cached";
import { requireListing } from "@/lib/catalog/lookup";
import type { SearchParams } from "@/lib/search-params";
import { buildListingMetadata } from "@/lib/seo/metadata";
import { parseCatalogQuery } from "@/lib/validation/catalog";

const { allProducts } = catalogContent;

type AllProductsPageProps = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: AllProductsPageProps): Promise<Metadata> {
  return buildListingMetadata(
    {
      title: allProducts.metaTitle,
      description: allProducts.metaDescription,
      path: allProducts.path,
    },
    parseCatalogQuery(await searchParams),
  );
}

// Every active product, with the sorting, filter and pages of a category.
export default async function AllProductsPage({ searchParams }: AllProductsPageProps) {
  const query = parseCatalogQuery(await searchParams);
  const listing = requireListing(await getAllProducts(), query);

  return (
    <ProductListing
      path={allProducts.path}
      heading={allProducts.heading}
      description={allProducts.description}
      listing={listing}
      query={query}
    />
  );
}
