import type { Metadata } from "next";
import { ArticleForm } from "@/components/admin/articles/ArticleForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { articleFormContent as content } from "@/content/pl/article-form";
import { listProductChoices } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.addTitle) },
};

export default async function NewArticlePage() {
  await requireAdmin(adminPaths.newArticle);
  return <ArticleForm article={null} products={await listProductChoices()} />;
}
