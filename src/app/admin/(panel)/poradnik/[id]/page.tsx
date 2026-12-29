import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleForm } from "@/components/admin/articles/ArticleForm";
import { adminContent } from "@/content/pl/admin";
import { articleFormContent as content } from "@/content/pl/article-form";
import { articleEditPath } from "@/lib/admin/article-paths";
import { getAdminArticle } from "@/lib/admin/articles";
import { listProductChoices } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/auth/session";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { articleIdSchema } from "@/lib/validation/article-form";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.editTitle) },
};

type EditArticlePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function EditArticlePage({ params, searchParams }: EditArticlePageProps) {
  const id = articleIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  await requireAdmin(articleEditPath(id.data));
  const [article, query] = await Promise.all([getAdminArticle(id.data), searchParams]);
  if (!article) notFound();
  return (
    <ArticleForm
      article={article}
      products={await listProductChoices(article.values.productIds)}
      justAdded={firstValue(query.dodano) === "1"}
    />
  );
}
