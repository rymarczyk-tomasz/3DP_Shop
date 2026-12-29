import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { ArticlesTable } from "@/components/admin/articles/ArticlesTable";
import { ListCard, Pagination } from "@/components/admin/ListNavigation";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminArticlesContent as content } from "@/content/pl/admin-articles";
import { articleFormContent } from "@/content/pl/article-form";
import { articlesHref, parseArticlesPage } from "@/lib/admin/article-paths";
import { listAdminArticles } from "@/lib/admin/articles";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminArticlesPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminArticlesPage({ searchParams }: AdminArticlesPageProps) {
  const requested = parseArticlesPage(await searchParams);
  await requireAdmin(articlesHref(requested));
  const { articles, total, page, totalPages } = await listAdminArticles(requested);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading size="panel">
          {content.title} <span className="text-muted">{total}</span>
        </PageHeading>
        <ButtonLink href={adminPaths.newArticle}>
          <Plus aria-hidden className="size-5" />
          {articleFormContent.add}
        </ButtonLink>
      </div>
      <ListCard>
        {total === 0 && <p className="text-muted">{content.list.empty}</p>}
        {/* Also with an empty list, so the message about the last deletion stays. */}
        <ArticlesTable articles={articles} />
        <Pagination
          label={content.pagination}
          page={page}
          totalPages={totalPages}
          hrefOf={articlesHref}
        />
      </ListCard>
    </div>
  );
}
