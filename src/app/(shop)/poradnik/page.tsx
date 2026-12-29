import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleGrid } from "@/components/guide/ArticleGrid";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { FilterLink } from "@/components/shop/FilterLink";
import { JsonLd } from "@/components/shop/JsonLd";
import { Pagination } from "@/components/shop/Pagination";
import { PageHeading } from "@/components/ui/Heading";
import { TextLink } from "@/components/ui/TextLink";
import { catalogContent } from "@/content/pl/catalog";
import { guideContent as content } from "@/content/pl/guide";
import { buildListingHref, paginate } from "@/lib/catalog/listing";
import { getArticles } from "@/lib/guide/cached";
import { articlePath, feedPath, guidePath } from "@/lib/guide/paths";
import { hasTopic, topicsOf } from "@/lib/guide/topics";
import type { SearchParams } from "@/lib/search-params";
import { linkListJsonLd } from "@/lib/seo/json-ld";
import { buildGuideMetadata } from "@/lib/seo/metadata";
import { parseGuideQuery } from "@/lib/validation/catalog";

const articlesPerPage = 12;

type GuidePageProps = { searchParams: Promise<SearchParams> };

// The query and what it shows. A topic no article has is no filter.
async function readGuide(searchParams: SearchParams) {
  const query = parseGuideQuery(searchParams);
  const articles = await getArticles();
  const topics = topicsOf(articles);
  const topic = topics.find(({ slug }) => slug === query.topic)?.slug ?? null;
  const matching = topic ? articles.filter((article) => hasTopic(article, topic)) : articles;
  return { page: query.page, topic, topics, matching, isEmpty: articles.length === 0 };
}

export async function generateMetadata({ searchParams }: GuidePageProps): Promise<Metadata> {
  return buildGuideMetadata(await readGuide(await searchParams));
}

export default async function GuidePage({ searchParams }: GuidePageProps) {
  const { page, topic, topics, matching, isEmpty } = await readGuide(await searchParams);
  const list = paginate(matching, page, articlesPerPage);
  if (page > list.totalPages) notFound();
  const hrefFor = (view: { topic: string | null; page?: number }) =>
    buildListingHref(guidePath, {
      temat: view.topic ?? undefined,
      page: view.page && view.page > 1 ? view.page : undefined,
    });

  return (
    <div className="page-shell py-6">
      <Breadcrumbs items={[{ name: content.heading, path: guidePath }]} />
      <PageHeading>{content.heading}</PageHeading>
      <p className="mt-2 mb-6 max-w-3xl text-muted">{content.description}</p>
      {isEmpty ? (
        <p className="text-muted">
          {content.nothingYet}{" "}
          <TextLink href={catalogContent.allProducts.path}>{content.nothingYetLink}</TextLink>
        </p>
      ) : (
        <>
          <JsonLd
            data={linkListJsonLd(
              list.items.map(({ title, slug }) => ({ name: title, path: articlePath(slug) })),
              (page - 1) * articlesPerPage + 1,
            )}
          />
          {topics.length > 1 && (
            <ul aria-label={content.topicsLabel} className="mb-6 flex flex-wrap gap-2">
              <li>
                <FilterLink href={guidePath} label={content.allTopics} isActive={topic === null} />
              </li>
              {topics.map(({ slug, label }) => (
                <li key={slug}>
                  <FilterLink
                    href={hrefFor({ topic: slug })}
                    label={label}
                    isActive={slug === topic}
                  />
                </li>
              ))}
            </ul>
          )}
          <ArticleGrid articles={list.items} headingLevel="h2" preloadCount={1} />
          <Pagination
            page={list.page}
            totalPages={list.totalPages}
            hrefFor={(number) => hrefFor({ topic, page: number })}
          />
          <p className="mt-6">
            {/* Not a page of the shop, so without the router. */}
            <a
              href={feedPath}
              className="inline-flex min-h-tap items-center text-accent-text underline"
            >
              {content.feed.link}
            </a>
          </p>
        </>
      )}
    </div>
  );
}
