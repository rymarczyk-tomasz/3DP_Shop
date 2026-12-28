import { ProductAvailability } from "@/generated/prisma/enums";
import { productPath } from "@/lib/catalog/navigation";
import { groszeToDecimal } from "@/lib/money";
import { absoluteUrl, siteName, siteUrl } from "@/lib/seo/site";
import type { ShopDetails } from "@/lib/settings/shop-details";
import type { CatalogImage, FaqEntry } from "@/lib/types/catalog";
import type { ResolvedPrice } from "@/lib/types/pricing";

type JsonLd = Record<string, unknown>;

const context = "https://schema.org";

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
};

export function productJsonLd(product: ProductJsonLdInput): JsonLd {
  const url = absoluteUrl(productPath(product.slug));
  const { reducedUntil } = product.price;

  return {
    "@context": context,
    "@type": "Product",
    name: product.name,
    description: product.description,
    sku: product.sku,
    image: product.images.map((image) => absoluteUrl(image.url)),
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

// The products of one page of a list, each pointing at its own page.
export function itemListJsonLd(
  products: readonly { name: string; slug: string }[],
  firstPosition = 1,
): JsonLd {
  return {
    "@context": context,
    "@type": "ItemList",
    itemListElement: products.map(({ name, slug }, index) => ({
      "@type": "ListItem",
      position: firstPosition + index,
      name,
      url: absoluteUrl(productPath(slug)),
    })),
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

// TODO(owner): add contactPoint once the shop has a public e-mail and phone number.
export function organizationJsonLd(
  sameAs: readonly string[],
  { company, contact }: Pick<ShopDetails, "company" | "contact">,
): JsonLd {
  return {
    "@context": context,
    "@type": "Organization",
    name: siteName,
    url: siteUrl,
    logo: absoluteUrl("/brand/logo-3dp-ciemne.svg"),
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
