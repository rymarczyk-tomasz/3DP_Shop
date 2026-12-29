import { guideContent } from "@/content/pl/guide";
import { articlePath, feedPath, guidePath } from "@/lib/guide/paths";
import { absoluteUrl } from "@/lib/seo/site";
import type { ArticleSummary } from "@/lib/types/guide";

const feedLimit = 20;

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

// Characters XML cannot hold at all are dropped, so one pasted by accident never breaks the feed.
const escapeXml = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/[&<>"']/g, (character) => entities[character]!);

const element = (name: string, text: string, attributes = "") =>
  `<${name}${attributes}>${escapeXml(text)}</${name}>`;

const dateOf = (iso: string) => new Date(iso).toUTCString();

// RSS 2.0 with the newest articles. The guid is the id, so a changed address is no new article.
export function buildFeed(articles: readonly ArticleSummary[]): string {
  const newest = articles.slice(0, feedLimit);
  const items = newest.map((article) =>
    [
      "<item>",
      element("title", article.title),
      element("link", absoluteUrl(articlePath(article.slug))),
      element("guid", article.id, ' isPermaLink="false"'),
      element("pubDate", dateOf(article.publishedAt)),
      element("description", article.lead),
      ...article.topics.map((topic) => element("category", topic)),
      "</item>",
    ].join(""),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    element("title", guideContent.feed.title),
    element("link", absoluteUrl(guidePath)),
    element("description", guideContent.metaDescription),
    element("language", "pl"),
    `<atom:link href="${escapeXml(absoluteUrl(feedPath))}" rel="self" type="application/rss+xml"/>`,
    ...items,
    "</channel>",
    "</rss>",
  ].join("\n");
}
