import type { Metadata } from "next";
import { catalogContent } from "@/content/pl/catalog";
import { errorPages } from "@/content/pl/errors";
import { guideContent } from "@/content/pl/guide";
import type { LegalPageContent } from "@/content/pl/legal";
import { uiContent } from "@/content/pl/ui";
import { isDefaultListingView, type ListingQuery } from "@/lib/catalog/listing";
import { categoryPath, productPath } from "@/lib/catalog/navigation";
import { articlePath, feedPath, guidePath } from "@/lib/guide/paths";
import { shareImageSize, shareImageUrl } from "@/lib/media/share-image-url";
import { siteName } from "@/lib/seo/site";
import type { CatalogImage, CategoryPageRecord, ProductPageRecord } from "@/lib/types/catalog";
import type { ArticlePageRecord } from "@/lib/types/guide";

const maxTitleLength = 60;
const maxDescriptionLength = 160;

const { meta } = catalogContent;

// A photo from the storage has a copy of the size social networks ask for.
function shareImageOf({ url, alt }: CatalogImage) {
  const shareUrl = shareImageUrl(url);
  return shareUrl ? { url: shareUrl, ...shareImageSize, alt } : { url, alt };
}

// 1200 x 630 with the logo, for pages without a photo of their own.
const defaultShareImage = {
  url: "/brand/og.png",
  width: 1200,
  height: 630,
  alt: uiContent.logoAlt,
};

function withBrand(title: string): string {
  const branded = `${title} | ${siteName}`;
  return branded.length <= maxTitleLength ? branded : title;
}

function truncateAtWord(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  const cut = text.slice(0, maxLength - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,.;:–-]+$/, "")}…`;
}

type PageMetadataInput = {
  title: string;
  description: string;
  path: string;
  image?: CatalogImage | null;
  noindex?: boolean;
  // An article instead of a plain page.
  article?: { publishedTime: string; modifiedTime: string; authors: string[] };
  // The address of the RSS feed the page belongs to.
  feed?: string;
};

export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const { title, description, path, image, noindex, article, feed } = input;
  // Social networks do not render SVG.
  const images = image && !image.url.endsWith(".svg") ? [shareImageOf(image)] : [defaultShareImage];

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: path,
      ...(feed ? { types: { "application/rss+xml": feed } } : {}),
    },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description,
      url: path,
      siteName,
      locale: "pl_PL",
      images,
      ...(article ? { type: "article", ...article } : { type: "website" }),
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

// The customer's own pages, such as the account and an order: never indexed, nothing to share.
export function privatePageMetadata(title: string): Metadata {
  return { title: { absolute: title }, robots: { index: false, follow: false } };
}

// An address without a page. Next.js adds the noindex of a 404 itself.
export const missingPageMetadata: Metadata = {
  title: { absolute: errorPages.notFound.metaTitle },
};

// Legal and contact pages. A template stays out of search engines until the final text is
// published.
export function legalPageMetadata(
  page: Omit<LegalPageContent, "sections">,
  { noindex } = { noindex: true },
): Metadata {
  return buildPageMetadata({
    title: page.metaTitle,
    description: page.metaDescription,
    path: page.path,
    noindex,
  });
}

function productTitle(product: ProductPageRecord): string {
  if (product.seoTitle) {
    return withBrand(product.seoTitle);
  }
  const titled = `${product.name} – ${product.categoryName}`;
  return withBrand(titled.length + siteName.length + 3 <= maxTitleLength ? titled : product.name);
}

function productDescription(product: ProductPageRecord): string {
  if (product.seoDescription) {
    return product.seoDescription;
  }
  const fits = product.fitsText ? ` ${meta.fitsPrefix} ${product.fitsText}.` : "";
  const room = maxDescriptionLength - meta.productCallToAction.length - 1;
  const description = `${product.description}${fits}`.replace(/\s+/g, " ");
  return `${truncateAtWord(description, room)} ${meta.productCallToAction}`;
}

export function buildProductMetadata(product: ProductPageRecord): Metadata {
  return buildPageMetadata({
    title: productTitle(product),
    description: productDescription(product),
    path: productPath(product.slug),
    image: product.images[0] ?? null,
  });
}

type ListingMetadataInput = Pick<PageMetadataInput, "title" | "description" | "path" | "image">;

// A sorted or filtered view points at the clean address with noindex. A further page is a page of
// its own (docs/SEO.md, section 2).
function buildPagedMetadata(
  { title, path, ...input }: PageMetadataInput,
  { page, isFiltered }: { page: number; isFiltered: boolean },
): Metadata {
  const numbered = !isFiltered && page > 1;

  return buildPageMetadata({
    title: withBrand(numbered ? meta.numberedTitle(title, page) : title),
    path: numbered ? `${path}?page=${page}` : path,
    ...input,
    noindex: isFiltered || input.noindex,
  });
}

export const buildListingMetadata = (input: ListingMetadataInput, query: ListingQuery) =>
  buildPagedMetadata(input, { page: query.page, isFiltered: !isDefaultListingView(query) });

type GuideView = { page: number; topic: string | null; isEmpty: boolean };

export const buildGuideMetadata = ({ page, topic, isEmpty }: GuideView) =>
  buildPagedMetadata(
    {
      title: guideContent.metaTitle,
      description: guideContent.metaDescription,
      path: guidePath,
      feed: feedPath,
      // Nothing to find before the first article.
      noindex: isEmpty,
    },
    { page, isFiltered: topic !== null },
  );

export function buildArticleMetadata(article: ArticlePageRecord): Metadata {
  return buildPageMetadata({
    title: withBrand(article.seoTitle ?? article.title),
    description:
      article.seoDescription ??
      truncateAtWord(article.lead.replace(/\s+/g, " "), maxDescriptionLength),
    path: articlePath(article.slug),
    image: article.cover,
    article: {
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      authors: [article.author],
    },
    feed: feedPath,
  });
}

function categoryDescription({ name, description, seoDescription }: CategoryPageRecord): string {
  if (seoDescription) return seoDescription;
  return truncateAtWord(
    (description ?? meta.categoryDescription(name)).replace(/\s+/g, " "),
    maxDescriptionLength,
  );
}

export function buildCategoryMetadata(category: CategoryPageRecord, query: ListingQuery): Metadata {
  return buildListingMetadata(
    {
      title: category.seoTitle ?? category.name,
      description: categoryDescription(category),
      path: categoryPath(category.slug),
      image: category.imageUrl ? { url: category.imageUrl, alt: category.name } : null,
    },
    query,
  );
}
