import { connection } from "next/server";
import { getArticles } from "@/lib/guide/cached";
import { buildFeed } from "@/lib/guide/feed";

// GET /poradnik/rss.xml. Per request with the articles from the cache, like sitemap.xml, so the
// build needs no database.
export async function GET(): Promise<Response> {
  await connection();
  return new Response(buildFeed(await getArticles()), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
