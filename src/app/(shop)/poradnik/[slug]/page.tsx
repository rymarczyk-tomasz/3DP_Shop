import type { Metadata } from "next";
import { ArticleSection } from "@/components/guide/ArticleGrid";
import { TableOfContents } from "@/components/guide/TableOfContents";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { JsonLd } from "@/components/shop/JsonLd";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { RichTextView } from "@/components/shop/RichText";
import { CoverImage } from "@/components/ui/CoverImage";
import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import { guideContent } from "@/content/pl/guide";
import { requireFound } from "@/lib/catalog/lookup";
import { toCatalogProducts } from "@/lib/catalog/product-view";
import { cn } from "@/lib/cn";
import { formatDatePL } from "@/lib/dates";
import { getArticlePage } from "@/lib/guide/cached";
import { articlePath, guidePath } from "@/lib/guide/paths";
import { outlineOf } from "@/lib/rich-text/outline";
import { articleJsonLd } from "@/lib/seo/json-ld";
import { buildArticleMetadata, missingPageMetadata } from "@/lib/seo/metadata";
import type { PageLookup } from "@/lib/types/catalog";
import type { ArticlePageRecord } from "@/lib/types/guide";
import { slugSchema } from "@/lib/validation/catalog";

const { article: content } = guideContent;

// The products below the text have prices, so the page follows the rules of a product page.
export const revalidate = 300;

// Pages are built on the first visit, so the build needs no database.
export function generateStaticParams() {
  return [];
}

type ArticlePageProps = { params: Promise<{ slug: string }> };

async function findArticle(slug: string): Promise<PageLookup<ArticlePageRecord>> {
  return slugSchema.safeParse(slug).success ? getArticlePage(slug) : { kind: "missing" };
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const lookup = await findArticle((await params).slug);
  return lookup.kind === "found" ? buildArticleMetadata(lookup.page) : missingPageMetadata;
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const article = requireFound(await findArticle((await params).slug));
  const { items: outline, ids } = outlineOf(article.body);
  const products = toCatalogProducts(article.products, new Date());
  const published = formatDatePL(new Date(article.publishedAt));
  const updated = formatDatePL(new Date(article.updatedAt));
  const hasContents = outline.length > 1;

  return (
    <div className="page-shell py-6">
      <JsonLd data={articleJsonLd(article)} />
      <Breadcrumbs
        items={[
          { name: guideContent.heading, path: guidePath },
          { name: article.title, path: articlePath(article.slug) },
        ]}
      />
      <article>
        <header className="max-w-3xl space-y-3 wrap-anywhere">
          <PageHeading className="leading-none">{article.title}</PageHeading>
          <p className="flex flex-wrap gap-x-4 text-sm text-muted">
            <span>{content.author(article.author)}</span>
            <time dateTime={article.publishedAt}>{content.published(published)}</time>
            {updated !== published && (
              <time dateTime={article.updatedAt}>{content.updated(updated)}</time>
            )}
          </p>
          <p className="text-lg whitespace-pre-line">{article.lead}</p>
        </header>
        <div
          className={cn(
            "mt-6 grid items-start gap-6",
            hasContents && "lg:grid-cols-[minmax(0,48rem)_minmax(0,1fr)]",
          )}
        >
          {hasContents && (
            <div className="lg:sticky lg:top-[calc(var(--sticky-offset)+1rem)] lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-var(--sticky-offset)-2rem)] lg:overflow-y-auto">
              <TableOfContents items={outline} />
            </div>
          )}
          <div className="max-w-3xl min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
            {article.cover && (
              <div className="relative aspect-video overflow-hidden rounded-card bg-surface-2">
                <CoverImage image={article.cover} sizes="(min-width: 768px) 48rem, 100vw" preload />
              </div>
            )}
            <RichTextView text={article.body} headingIds={ids} />
          </div>
        </div>
      </article>

      {products.length > 0 && (
        <section className="mt-12">
          <SectionHeading size="page" className="mb-4">
            {content.products}
          </SectionHeading>
          <ProductGrid products={products} />
        </section>
      )}
      <ArticleSection heading={content.similar} articles={article.similar} />
    </div>
  );
}
