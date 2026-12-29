import Link from "next/link";
import { CoverImage } from "@/components/ui/CoverImage";
import { SectionHeading } from "@/components/ui/Heading";
import { formatDatePL } from "@/lib/dates";
import { articlePath } from "@/lib/guide/paths";
import type { ArticleSummary } from "@/lib/types/guide";

type ArticleGridProps = {
  articles: readonly ArticleSummary[];
  headingLevel?: "h2" | "h3";
  // How many covers are above the fold.
  preloadCount?: number;
};

export function ArticleGrid({
  articles,
  headingLevel: Heading = "h3",
  preloadCount = 0,
}: ArticleGridProps) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {articles.map(({ id, slug, title, lead, cover, publishedAt }, index) => (
        <li key={id}>
          <article className="relative flex h-full flex-col gap-3 rounded-card bg-surface p-3.5">
            <div className="relative aspect-video overflow-hidden rounded-media bg-surface-2">
              <CoverImage
                image={cover}
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                preload={index < preloadCount}
              />
            </div>
            <div className="space-y-1 px-1.5 pb-1.5 wrap-anywhere">
              <p className="text-[13px] text-muted">
                <time dateTime={publishedAt}>{formatDatePL(new Date(publishedAt))}</time>
              </p>
              <Heading className="text-lg font-bold">
                {/* The link covers the whole card. */}
                <Link href={articlePath(slug)} className="after:absolute after:inset-0">
                  {title}
                </Link>
              </Heading>
              <p className="line-clamp-4 text-muted">{lead}</p>
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}

type ArticleSectionProps = { heading: string; articles: readonly ArticleSummary[] };

// A few articles below the content of another page.
export function ArticleSection({ heading, articles }: ArticleSectionProps) {
  if (articles.length === 0) return null;
  return (
    <section className="mt-12">
      <SectionHeading size="page" className="mb-4">
        {heading}
      </SectionHeading>
      <ArticleGrid articles={articles} />
    </section>
  );
}
