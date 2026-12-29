import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { guideDrafts } from "../../prisma/guide-drafts";
import { RichTextView } from "@/components/shop/RichText";
import { articleFormContent } from "@/content/pl/article-form";
import { guideContent } from "@/content/pl/guide";
import { buildFeed } from "@/lib/guide/feed";
import { readinessGaps } from "@/lib/guide/ready";
import { similarTo } from "@/lib/guide/similar";
import { hasTopic, parseTopics, topicsOf } from "@/lib/guide/topics";
import { shareImageUrl } from "@/lib/media/share-image-url";
import { cleanRichText, readRichText } from "@/lib/rich-text/clean";
import { imagesOf, outlineOf } from "@/lib/rich-text/outline";
import { richTextToPlain } from "@/lib/rich-text/plain";
import { articleJsonLd } from "@/lib/seo/json-ld";
import { buildArticleMetadata, buildGuideMetadata } from "@/lib/seo/metadata";
import { absoluteUrl } from "@/lib/seo/site";
import type { ArticlePageRecord, ArticleSummary } from "@/lib/types/guide";
import { articleFormSchema, type ArticleFormInput } from "@/lib/validation/article-form";
import { parseGuideQuery } from "@/lib/validation/catalog";
import { articleBody, articleInput, heading, paragraph, photo } from "../helpers/article-form";

const file = "0f8fad5bd9cb469fa16570867728950e.webp";
const photoUrl = `/media/articles/${file}`;

const summary = (changes: Partial<ArticleSummary> = {}): ArticleSummary => ({
  id: "a1",
  slug: "porzadek-w-szafie",
  title: "Porządek w szafie",
  lead: "Wstęp.",
  cover: null,
  topics: [],
  publishedAt: "2027-01-05T10:00:00.000Z",
  ...changes,
});

const page = (changes: Partial<ArticlePageRecord> = {}): ArticlePageRecord => ({
  ...summary(),
  body: articleBody(paragraph("Treść.")),
  author: "3DP",
  updatedAt: "2027-01-06T10:00:00.000Z",
  seoTitle: null,
  seoDescription: null,
  products: [],
  similar: [],
  ...changes,
});

function problemsOf(changes: Partial<ArticleFormInput>): Record<string, string> {
  const result = articleFormSchema.safeParse(articleInput(changes));
  return Object.fromEntries(
    (result.error?.issues ?? []).map(({ path, message }) => [path.join("."), message]),
  );
}

describe("the text of an article", () => {
  const body = articleBody(heading(2, "Szafa"), heading(3, "Mały sejf"), photo(photoUrl));

  it("keeps two levels of headings and the photos of the guide", () => {
    expect(readRichText(body, "article")).toEqual({ text: body, complete: true });
  });

  it("has no photos and one level of headings in a description", () => {
    expect(cleanRichText(body)).toEqual(articleBody(heading(3, "Szafa"), heading(3, "Mały sejf")));
  });

  it.each([
    ["another site", { src: `https://evil.example${photoUrl}` }],
    ["another folder", { src: `/media/products/${file}` }],
    ["a path out of the folder", { src: "/media/articles/../x.webp" }],
    ["a script", { src: "javascript:alert(1)" }],
    ["no description", { alt: " " }],
    ["no size", { width: null }],
    ["a size that is no number", { height: "30 onload=x" }],
  ])("refuses a photo with %s instead of dropping it in silence", (_, attrs) => {
    const image = {
      type: "image",
      attrs: { src: photoUrl, alt: "Szafa", width: 4, height: 3, ...attrs },
    };
    const { text, complete } = readRichText({ type: "doc", content: [image] }, "article");
    expect(text).toBeNull();
    expect(complete).toBe(false);
  });

  it("drops what a photo has beyond the known attributes", () => {
    const image = photo(photoUrl);
    const dressed = { ...image, attrs: { ...(image as { attrs: object }).attrs, onerror: "x" } };
    expect(cleanRichText({ type: "doc", content: [dressed] }, "article")).toEqual(
      articleBody(image),
    );
  });
});

describe("the table of contents", () => {
  it("gives equal and empty headings addresses of their own", () => {
    const text = articleBody(
      heading(2, "Żółta szafa"),
      { type: "heading", attrs: { level: 2 } },
      heading(3, "Żółta szafa"),
      heading(2, "???"),
    );
    expect(outlineOf(text).items).toEqual([
      { id: "sekcja-zolta-szafa", text: "Żółta szafa", level: 2 },
      { id: "sekcja-zolta-szafa-2", text: "Żółta szafa", level: 3 },
      { id: "sekcja-3", text: "???", level: 2 },
    ]);
  });

  it("links to the headings of the rendered text", () => {
    const text = articleBody(heading(2, "Szafa"), heading(3, "Sejf"), photo(photoUrl, "Mój sejf"));
    const html = renderToStaticMarkup(
      createElement(RichTextView, { text, headingIds: outlineOf(text).ids }),
    );
    expect(html).toMatch(/<h2[^>]* id="sekcja-szafa"[^>]*>Szafa<\/h2>/);
    expect(html).toMatch(/<h3[^>]* id="sekcja-sejf"[^>]*>Sejf<\/h3>/);
    expect(html).toContain('alt="Mój sejf"');
    expect(imagesOf(text).map(({ src }) => src)).toEqual([photoUrl]);
  });
});

describe("topics", () => {
  it("reads them as typed, each once", () => {
    expect(parseTopics(" Druk 3D,, druk  3d , Szafa na  broń,!")).toEqual([
      "Druk 3D",
      "Szafa na broń",
    ]);
  });

  it("lists the ones in use by the alphabet and filters by the slug", () => {
    const articles = [{ topics: ["Żel", "Druk 3D"] }, { topics: ["druk 3D", "Łuska"] }];
    expect(topicsOf(articles)).toEqual([
      { slug: "druk-3d", label: "Druk 3D" },
      { slug: "luska", label: "Łuska" },
      { slug: "zel", label: "Żel" },
    ]);
    expect(hasTopic(articles[1]!, "druk-3d")).toBe(true);
    expect(hasTopic(articles[1]!, "zel")).toBe(false);
  });
});

it("shows the articles with shared topics first, then products, then the newest", () => {
  const other = (id: string, topics: string[], productIds: string[]) => ({
    id,
    topics,
    productIds,
  });
  const article = other("a", ["Szafa", "Druk"], ["p1", "p2"]);
  const others = [
    other("newest", [], []),
    other("a", ["Szafa", "Druk"], ["p1"]),
    other("product", [], ["p2"]),
    other("one-topic", ["szafa"], []),
    other("two-topics", ["Druk", "Szafa"], []),
  ];
  expect(similarTo(article, others).map(({ id }) => id)).toEqual([
    "two-topics",
    "one-topic",
    "product",
  ]);
});

describe("the form of an article", () => {
  const { errors } = articleFormContent;

  it("saves an unfinished draft", () => {
    expect(problemsOf({ body: null })).toEqual({});
    expect(problemsOf({ body: articleBody(paragraph("TODO(owner): opisz")) })).toEqual({});
  });

  it("needs a title, a lead and an author", () => {
    expect(problemsOf({ name: " ", lead: "", author: "" })).toEqual({
      name: errors.name,
      lead: errors.lead,
      author: errors.author,
    });
  });

  it("wants a description of the cover", () => {
    expect(problemsOf({ coverUrl: photoUrl })).toEqual({ coverAlt: errors.coverAlt });
    expect(problemsOf({ coverUrl: photoUrl, coverAlt: "Szafa" })).toEqual({});
  });

  it("limits topics and products", () => {
    expect(problemsOf({ topics: "a,b,c,d,e,f,g" })).toEqual({ topics: errors.tooManyTopics(6) });
    expect(problemsOf({ topics: "x".repeat(31) })).toEqual({ topics: errors.longTopic(30) });
    const productIds = Array.from({ length: 13 }, (_, index) => `p${index}`);
    expect(problemsOf({ productIds })).toEqual({ productIds: errors.tooManyProducts(12) });
  });

  it.each<[string, Partial<ArticleFormInput>]>([
    ["body", { body: articleBody(paragraph("todo: dopisz")) }],
    ["body", { body: articleBody(photo(photoUrl, "TODO opis")) }],
    ["lead", { lead: "TODO(owner): wstęp" }],
    ["coverAlt", { coverUrl: photoUrl, coverAlt: "TODO" }],
    ["topics", { topics: "Szafa, TODO" }],
    ["seoDescription", { seoDescription: "TODO" }],
  ])("does not publish a note to the owner in the %s", (field, changes) => {
    expect(problemsOf({ published: true, ...changes })).toHaveProperty(field);
    expect(problemsOf(changes)).toEqual({});
  });

  it("reads notes only in the texts, whatever else the form holds", () => {
    expect(problemsOf({ published: true, slug: "todo-lista" })).toEqual({});
  });

  it("does not publish an article without a text", () => {
    expect(problemsOf({ published: true, body: null })).toEqual({ body: errors.notReady.empty });
    expect(problemsOf({ published: true })).toEqual({});
  });

  it("keeps a draft of nothing but a photo, and does not publish it", () => {
    const body = articleBody(photo(photoUrl));
    expect(articleFormSchema.parse(articleInput({ body })).body).toEqual({ rich: body, plain: "" });
    expect(problemsOf({ published: true, body })).toEqual({ body: errors.notReady.empty });
  });

  it("does not mistake a word for a note", () => {
    expect(problemsOf({ published: true, lead: "Metodologia i autodopełnianie." })).toEqual({});
  });
});

describe("the first drafts", () => {
  it.each(guideDrafts.map((draft) => [draft.slug, draft] as const))(
    "%s is an outline that cannot be published yet",
    (slug, { title: name, topics, body, ...draft }) => {
      const input = articleInput({ ...draft, name, slug, body, topics: topics.join(", ") });
      const data = articleFormSchema.parse(input);
      expect(data.body?.rich).toEqual(body);
      expect(readinessGaps(data)).toEqual([{ field: "body", reason: "note" }]);
      expect(outlineOf(body).items.length).toBeGreaterThan(3);
      expect(richTextToPlain(body)).toContain("TODO(owner): ");
      expect(`${draft.seoTitle} | 3DP`.length).toBeLessThanOrEqual(60);
      expect(draft.seoDescription.length).toBeGreaterThanOrEqual(140);
      expect(draft.seoDescription.length).toBeLessThanOrEqual(160);
    },
  );

  it("has six articles, each with its own address", () => {
    expect(new Set(guideDrafts.map(({ slug }) => slug)).size).toBe(6);
  });
});

describe("the RSS feed", () => {
  it("escapes what the owner typed and drops what XML cannot hold", () => {
    const feed = buildFeed([
      summary({ title: 'A & B <"C">', lead: "Raz\u0000 dwa\u000b", topics: ["Druk 3D"] }),
    ]);
    expect(feed).toContain("<title>A &amp; B &lt;&quot;C&quot;&gt;</title>");
    expect(feed).toContain("<description>Raz dwa</description>");
    expect(feed).toContain("<category>Druk 3D</category>");
    expect(feed).toContain(`<link>${absoluteUrl("/poradnik/porzadek-w-szafie")}</link>`);
    expect(feed).toContain("<pubDate>Tue, 05 Jan 2027 10:00:00 GMT</pubDate>");
  });

  it("holds the newest twenty and is valid when empty", () => {
    const many = Array.from({ length: 25 }, (_, index) => summary({ id: `a${index}` }));
    expect(buildFeed(many).match(/<item>/g)).toHaveLength(20);
    expect(buildFeed([])).toContain("</channel>");
  });
});

describe("the metadata of the guide", () => {
  it("has a title and a description of the length search results show", () => {
    expect(`${guideContent.metaTitle} | 3DP`.length).toBeLessThanOrEqual(60);
    expect(guideContent.metaDescription.length).toBeGreaterThanOrEqual(140);
    expect(guideContent.metaDescription.length).toBeLessThanOrEqual(160);
  });

  it("gives a further page its own address, and a topic none", () => {
    const further = buildGuideMetadata({ page: 2, topic: null, isEmpty: false });
    expect(further.alternates?.canonical).toBe("/poradnik?page=2");
    expect(further.alternates?.types).toEqual({ "application/rss+xml": "/poradnik/rss.xml" });
    expect(further.robots).toBeUndefined();

    const topic = buildGuideMetadata({ page: 2, topic: "druk-3d", isEmpty: false });
    expect(topic.alternates?.canonical).toBe("/poradnik");
    expect(topic.robots).toEqual({ index: false, follow: true });
  });

  it("keeps an empty guide out of the index", () => {
    const metadata = buildGuideMetadata({ page: 1, topic: null, isEmpty: true });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("reads the address of the list and ignores nonsense", () => {
    expect(parseGuideQuery({ temat: "druk-3d", page: "2" })).toEqual({ topic: "druk-3d", page: 2 });
    expect(parseGuideQuery({ temat: "<script>", page: "-1" })).toEqual({ topic: null, page: 1 });
    expect(parseGuideQuery({ temat: ["druk-3d", "x"] })).toEqual({ topic: "druk-3d", page: 1 });
  });

  it("describes an article with its cover, dates and author", () => {
    const cover = { url: photoUrl, alt: "Szafa" };
    const metadata = buildArticleMetadata(page({ cover, lead: "Wstęp.\n".repeat(60) }));
    expect(metadata.title).toEqual({ absolute: "Porządek w szafie | 3DP" });
    expect(metadata.description!.length).toBeLessThanOrEqual(160);
    expect(metadata.description).not.toContain("\n");
    expect(metadata.openGraph).toMatchObject({
      type: "article",
      publishedTime: "2027-01-05T10:00:00.000Z",
      modifiedTime: "2027-01-06T10:00:00.000Z",
      images: [{ url: `/media/share/${file}`, width: 1200, height: 630 }],
    });
    expect(buildArticleMetadata(page({ seoTitle: "Inny" })).title).toEqual({
      absolute: "Inny | 3DP",
    });
  });
});

describe("the structured data of an article", () => {
  it("names the shop as the author of its own texts and anyone else as a person", () => {
    const own = articleJsonLd(page({ cover: { url: photoUrl, alt: "Szafa" } }));
    expect(own).toMatchObject({
      "@type": "Article",
      headline: "Porządek w szafie",
      image: [absoluteUrl(photoUrl)],
      datePublished: "2027-01-05T10:00:00.000Z",
      dateModified: "2027-01-06T10:00:00.000Z",
      author: { "@type": "Organization", name: "3DP" },
      publisher: { "@type": "Organization", logo: { "@type": "ImageObject" } },
      mainEntityOfPage: { "@id": absoluteUrl("/poradnik/porzadek-w-szafie") },
    });
    const guest = articleJsonLd(page({ author: "Jan Kowalski" }));
    expect(guest.author).toEqual({ "@type": "Person", name: "Jan Kowalski" });
    expect(guest).not.toHaveProperty("image");
  });
});

describe("the share copy of a photo", () => {
  it("has an address of its own only for a photo of the shop", () => {
    expect(shareImageUrl(photoUrl)).toBe(`/media/share/${file}`);
    expect(shareImageUrl("https://example.com/a.webp")).toBeNull();
    expect(shareImageUrl("/brand/og.png")).toBeNull();
  });
});
