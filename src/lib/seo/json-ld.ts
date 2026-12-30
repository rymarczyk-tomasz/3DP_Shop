import { ProductAvailability } from "@/generated/prisma/enums";
import { productPath } from "@/lib/catalog/navigation";
import { articlePath } from "@/lib/guide/paths";
import { groszeToDecimal } from "@/lib/money";
import { absoluteUrl, siteName, siteUrl } from "@/lib/seo/site";
import type { ShopDetails } from "@/lib/settings/shop-details";
import type { CatalogImage, FaqEntry } from "@/lib/types/catalog";
import type { ArticlePageRecord } from "@/lib/types/guide";
import type { ResolvedPrice } from "@/lib/types/pricing";
import type { ProductReviews } from "@/lib/types/reviews";

type JsonLd = Record<string, unknown>;

const context = "https://schema.org";
const logoUrl = absoluteUrl("/brand/logo-3dp-ciemne.svg");

// A "<" in shop content must not be able to close the script tag.
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function schemaAvailability(availability: ProductAvailability, salesPaused: boolean): string {
  if (salesPaused) return `${context}/OutOfStock`;
  return availability === ProductAvailability.MADE_TO_ORDER
    ? `${context}/MadeToOrder`
    : `${context}/InStock`;
}

type ProductJsonLdInput = {
  slug: string;
  name: string;
  description: string;
  sku: string;
  images: readonly CatalogImage[];
  price: ResolvedPrice;
  availability: ProductAvailability;
  salesPaused: boolean;
  // Approved ones only, and never without one (src/lib/reviews/product-reviews.ts).
  reviews: ProductReviews | null;
};

// The rating of the shop on Allegro never gets in here: it says nothing about one product.
function reviewsJsonLd({ average, count, reviews }: ProductReviews): JsonLd {
  // Google wants the name of a person, so one whose name is gone only counts in the average.
  const named = reviews.filter(({ authorName }) => authorName !== "");
  return {
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: average,
      reviewCount: count,
      bestRating: 5,
      worstRating: 1,
    },
    ...(named.length > 0
      ? {
          review: named.map(({ authorName, rating, body, publishedAt }) => ({
            "@type": "Review",
            author: { "@type": "Person", name: authorName },
            datePublished: publishedAt.slice(0, 10),
            reviewRating: { "@type": "Rating", ratingValue: rating, bestRating: 5, worstRating: 1 },
            ...(body ? { reviewBody: body } : {}),
          })),
        }
      : {}),
  };
}

export function productJsonLd(product: ProductJsonLdInput): JsonLd {
  const url = absoluteUrl(productPath(product.slug));
  const { reducedUntil } = product.price;

  return {
    "@context": context,
    "@type": "Product",
    name: product.name,
    description: product.description,
    sku: product.sku,
    // An empty list is an error for Google.
    ...(product.images.length > 0
      ? { image: product.images.map((image) => absoluteUrl(image.url)) }
      : {}),
    brand: { "@type": "Brand", name: siteName },
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "PLN",
      price: groszeToDecimal(product.price.gross),
      availability: schemaAvailability(product.availability, product.salesPaused),
      itemCondition: `${context}/NewCondition`,
      ...(reducedUntil ? { priceValidUntil: reducedUntil.toISOString().slice(0, 10) } : {}),
    },
    ...(product.reviews ? reviewsJsonLd(product.reviews) : {}),
  };
}

export function breadcrumbJsonLd(items: readonly { name: string; path: string }[]): JsonLd {
  return {
    "@context": context,
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

// One page of a list, each item pointing at its own page.
export function linkListJsonLd(
  links: readonly { name: string; path: string }[],
  firstPosition = 1,
): JsonLd {
  return {
    "@context": context,
    "@type": "ItemList",
    itemListElement: links.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: firstPosition + index,
      name,
      url: absoluteUrl(path),
    })),
  };
}

export const itemListJsonLd = (
  products: readonly { name: string; slug: string }[],
  firstPosition?: number,
) =>
  linkListJsonLd(
    products.map(({ name, slug }) => ({ name, path: productPath(slug) })),
    firstPosition,
  );

type ArticleJsonLdInput = Pick<
  ArticlePageRecord,
  "slug" | "title" | "lead" | "cover" | "author" | "topics" | "publishedAt" | "updatedAt"
>;

export function articleJsonLd(article: ArticleJsonLdInput): JsonLd {
  const url = absoluteUrl(articlePath(article.slug));
  const shop = {
    "@type": "Organization",
    name: siteName,
    url: siteUrl,
    logo: { "@type": "ImageObject", url: logoUrl },
  };
  return {
    "@context": context,
    "@type": "Article",
    headline: article.title,
    description: article.lead,
    inLanguage: "pl",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    ...(article.cover ? { image: [absoluteUrl(article.cover.url)] } : {}),
    ...(article.topics.length > 0 ? { keywords: article.topics.join(", ") } : {}),
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    // The shop signs its own texts; anyone else is a person.
    author: article.author === siteName ? shop : { "@type": "Person", name: article.author },
    publisher: shop,
  };
}

export function faqJsonLd(faqs: readonly FaqEntry[]): JsonLd {
  return {
    "@context": context,
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

export function organizationJsonLd(
  sameAs: readonly string[],
  { company, contact }: Pick<ShopDetails, "company" | "contact">,
): JsonLd {
  return {
    "@context": context,
    "@type": "Organization",
    name: siteName,
    url: siteUrl,
    logo: logoUrl,
    sameAs,
    ...(company ? { legalName: company.name, taxID: company.nip } : {}),
    ...(contact.email || contact.phone
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer service",
            availableLanguage: "Polish",
            ...(contact.email ? { email: contact.email } : {}),
            ...(contact.phone ? { telephone: `+48${contact.phone}` } : {}),
          },
        }
      : {}),
  };
}

export function websiteJsonLd(): JsonLd {
  return {
    "@context": context,
    "@type": "WebSite",
    name: siteName,
    url: siteUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${siteUrl}/szukaj?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}
