import type { Metadata } from "next";
import { ArticleSection } from "@/components/guide/ArticleGrid";
import { FaqSection } from "@/components/shop/FaqSection";
import { JsonLd } from "@/components/shop/JsonLd";
import { ProductListing } from "@/components/shop/ProductListing";
import { RichTextView } from "@/components/shop/RichText";
import { SectionHeading } from "@/components/ui/Heading";
import { catalogContent } from "@/content/pl/catalog";
import { guideContent } from "@/content/pl/guide";
import { getCategoryPage } from "@/lib/catalog/cached";
import { requireFound, requireListing } from "@/lib/catalog/lookup";
import { categoryPath } from "@/lib/catalog/navigation";
import { getCategoryArticles } from "@/lib/guide/cached";
import type { SearchParams } from "@/lib/search-params";
import { faqJsonLd } from "@/lib/seo/json-ld";
import { buildCategoryMetadata, missingPageMetadata } from "@/lib/seo/metadata";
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

// Redirects and 404s belong to the page; a missing category gets the title of the 404.
export async function generateMetadata({
  params,
  searchParams,
}: CategoryPageProps): Promise<Metadata> {
  const lookup = await findCategory((await params).slug);
  if (lookup.kind !== "found") {
    return missingPageMetadata;
  }
  return buildCategoryMetadata(lookup.page, parseCatalogQuery(await searchParams));
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const category = requireFound(await findCategory((await params).slug));
  const query = parseCatalogQuery(await searchParams);
  const listing = requireListing(category.products, query);
  // The long text and the questions belong to the first page, so the others do not repeat them.
  const isFirstPage = listing.page === 1;
  const articles = isFirstPage ? await getCategoryArticles(category.slug) : [];

  return (
    <ProductListing
      path={categoryPath(category.slug)}
      heading={category.name}
      description={category.description}
      listing={listing}
      query={query}
    >
      {isFirstPage && category.faqs.length > 0 && <JsonLd data={faqJsonLd(category.faqs)} />}
      {isFirstPage && category.longDescription && (
        <section className="mt-12 max-w-3xl">
          <SectionHeading size="page" className="mb-2">
            {text.moreHeading}
          </SectionHeading>
          <RichTextView text={category.longDescription} />
        </section>
      )}
      {isFirstPage && <FaqSection heading={text.faqHeading} faqs={category.faqs} />}
      <ArticleSection heading={guideContent.categoryHeading} articles={articles} />
    </ProductListing>
  );
}
