import { db } from "@/lib/db";
import { articlePath, guidePath } from "@/lib/guide/paths";
import type { SitemapEntry } from "@/lib/types/catalog";

// Nothing at all before the first published article: the guide is empty until then.
export async function fetchGuideSitemapEntries(): Promise<SitemapEntry[]> {
  const articles = await db.article.findMany({
    where: { published: true },
    orderBy: { updatedAt: "desc" },
    select: { slug: true, updatedAt: true },
  });
  const entries = articles.map(({ slug, updatedAt }) => ({
    path: articlePath(slug),
    lastModified: updatedAt.toISOString(),
  }));
  const [latest] = entries;
  return latest ? [{ path: guidePath, lastModified: latest.lastModified }, ...entries] : [];
}
