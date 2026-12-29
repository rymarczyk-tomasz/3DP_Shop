import type { Metadata } from "next";
import { catalogContent } from "@/content/pl/catalog";
import type { LegalPageContent } from "@/content/pl/legal";
import { uiContent } from "@/content/pl/ui";
import { isDefaultListingView, type ListingQuery } from "@/lib/catalog/listing";
import { categoryPath, productPath } from "@/lib/catalog/navigation";
import { siteName } from "@/lib/seo/site";
import type { CatalogImage, CategoryPageRecord, ProductPageRecord } from "@/lib/types/catalog";

const maxTitleLength = 60;
const maxDescriptionLength = 160;

const { meta } = catalogContent;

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
};

export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const { title, description, path, image, noindex } = input;
  // Social networks do not render SVG.
  const images = image && !image.url.endsWith(".svg") ? [image] : [defaultShareImage];

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description,
      url: path,
      siteName,
      locale: "pl_PL",
      type: "website",
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

// The customer's own pages, such as the account and an order: never indexed, nothing to share.
export function privatePageMetadata(title: string): Metadata {
  return { title: { absolute: title }, robots: { index: false, follow: false } };
}

// Legal and contact pages. A template stays out of search engines until the final text is published.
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
export function buildListingMetadata(input: ListingMetadataInput, query: ListingQuery): Metadata {
  const { title, description, path, image } = input;
  const { page } = query;
  const isFiltered = !isDefaultListingView(query);
  const numbered = !isFiltered && page > 1;

  return buildPageMetadata({
    title: withBrand(numbered ? meta.numberedTitle(title, page) : title),
    description,
    path: numbered ? `${path}?page=${page}` : path,
    image,
    noindex: isFiltered,
  });
}

function categoryDescription({ name, description, seoDescription }: CategoryPageRecord): string {
  if (seoDescription) return seoDescription;
  return truncateAtWord((description ?? name).replace(/\s+/g, " "), maxDescriptionLength);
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
