import type { Metadata } from "next";
import { FaqSection } from "@/components/shop/FaqSection";
import { JsonLd } from "@/components/shop/JsonLd";
import { ProductListing } from "@/components/shop/ProductListing";
import { RichTextView } from "@/components/shop/RichText";
import { SectionHeading } from "@/components/ui/Heading";
import { catalogContent } from "@/content/pl/catalog";
import { getCategoryPage } from "@/lib/catalog/cached";
import { requireFound, requireListing } from "@/lib/catalog/lookup";
import { categoryPath } from "@/lib/catalog/navigation";
import type { SearchParams } from "@/lib/search-params";
import { faqJsonLd } from "@/lib/seo/json-ld";
import { buildCategoryMetadata } from "@/lib/seo/metadata";
import type { CategoryPageRecord, PageLookup } from "@/lib/types/catalog";
import { parseCatalogQuery, slugSchema } from "@/lib/validation/catalog";

const { listing: text } = catalogContent;

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
};

async function findCategory(slug: string): Promise<PageLookup<CategoryPageRecord>> {
  return slugSchema.safeParse(slug).success ? getCategoryPage(slug) : { kind: "missing" };
}

// Redirects and 404s belong to the page, so metadata only describes a category that exists.
export async function generateMetadata({
  params,
  searchParams,
}: CategoryPageProps): Promise<Metadata> {
  const lookup = await findCategory((await params).slug);
  if (lookup.kind !== "found") {
    return {};
  }
  return buildCategoryMetadata(lookup.page, parseCatalogQuery(await searchParams));
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const category = requireFound(await findCategory((await params).slug));
  const query = parseCatalogQuery(await searchParams);
  const listing = requireListing(category.products, query);

  return (
    <ProductListing
      path={categoryPath(category.slug)}
      heading={category.name}
      description={category.description}
      listing={listing}
      query={query}
    >
      {category.faqs.length > 0 && <JsonLd data={faqJsonLd(category.faqs)} />}
      {category.longDescription && (
        <section className="mt-12 max-w-3xl">
          <SectionHeading size="page" className="mb-2">
            {text.moreHeading}
          </SectionHeading>
          <RichTextView text={category.longDescription} />
        </section>
      )}
      <FaqSection heading={text.faqHeading} faqs={category.faqs} />
    </ProductListing>
  );
}
