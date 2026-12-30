import { z } from "zod";
import { legalPages, type LegalPageContent } from "@/content/pl/legal";
import { LegalDocumentKind } from "@/generated/prisma/enums";
import type { RichBlock, RichText } from "@/lib/types/rich-text";
import type { ShopDetails } from "@/lib/settings/shop-details";
import { formatPhone } from "@/lib/settings/shop-details";
import { formatPLN } from "@/lib/money";

// The legal texts the owner edits in /admin/ustawienia/dokumenty. Until the first version of one
// is published, the shop shows its template from src/content/pl/legal.ts, without the parts that
// still need the owner or a lawyer.

export const legalTemplates: Record<LegalDocumentKind, LegalPageContent> = {
  TERMS: legalPages.terms,
  PRIVACY: legalPages.privacy,
  RETURNS: legalPages.returns,
  DELIVERY: legalPages.deliveryAndPayments,
  COOKIES: legalPages.cookies,
};

export const legalKinds = Object.values(LegalDocumentKind);
export const legalKindSchema = z.enum(LegalDocumentKind);

// The address of its form in the panel: "/admin/ustawienia/dokumenty/regulamin".
export const legalSlug = (kind: LegalDocumentKind) => legalTemplates[kind].path.slice(1);

export const legalKindOf = (slug: string): LegalDocumentKind | null =>
  legalKinds.find((kind) => legalSlug(kind) === slug) ?? null;

// Recorded with an acceptance as long as nothing is published.
export const templateVersion = "2026-11-draft";

// The newsletter has no document of its own, only the sentence next to the box.
export const newsletterConsentVersion = "2026-11-draft";

// Nor has the consent to an e-mail asking for a review (src/content/pl/reviews.ts, consent).
export const reviewRequestConsentVersion = "2026-12-draft";

// "[E-MAIL]" and other places that wait for the owner, also "[ NIP ]", "[...]" and "[]".
const placeholder = /\[\s*(?:[\p{Lu}.…_-][^\]]*)?\]/gu;

export const hasPlaceholder = (text: string) => text.match(placeholder) !== null;

export type TemplateFacts = Pick<ShopDetails, "company" | "contact"> & {
  freeShippingThresholdGross: number | null;
  // The name of the analytics service, or null when the shop uses none.
  analytics: string | null;
};

function fill(
  text: string,
  { company, contact, freeShippingThresholdGross, analytics }: TemplateFacts,
) {
  const values: Record<string, string | null | undefined> = {
    "[NAZWA FIRMY]": company?.name,
    "[ADRES]": company && `${company.street}, ${company.postalCode} ${company.city}`,
    "[NIP]": company?.nip,
    "[REGON]": company?.regon,
    "[E-MAIL]": contact.email,
    "[TELEFON]": contact.phone && formatPhone(contact.phone),
    "[PRÓG DARMOWEJ DOSTAWY]":
      freeShippingThresholdGross === null ? null : formatPLN(freeShippingThresholdGross),
    "[NARZĘDZIE ANALITYCZNE]": analytics,
  };
  return text.replace(placeholder, (token) => values[token] ?? token);
}

type Sections = LegalPageContent["sections"];

export const fillTemplate = (sections: Sections, facts: TemplateFacts): Sections =>
  sections.map(({ heading, paragraphs }) => ({
    heading,
    paragraphs: paragraphs.map((paragraph) => fill(paragraph, facts)),
  }));

// What customers may read: no paragraph with an empty place in it, and no heading without text.
export const publicSections = (sections: Sections, facts: TemplateFacts): Sections =>
  fillTemplate(sections, facts)
    .map(({ heading, paragraphs }) => ({
      heading,
      paragraphs: paragraphs.filter((paragraph) => !hasPlaceholder(paragraph)),
    }))
    .filter(({ paragraphs }) => paragraphs.length > 0);

// The template in the editor, with the empty places left in for the owner to see.
export const templateToRichText = (sections: Sections): RichText => ({
  type: "doc",
  content: sections.flatMap(({ heading, paragraphs }): RichBlock[] => [
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: heading }] },
    ...paragraphs.map((text): RichBlock => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  ]),
});

// "2027-01-15", then "2027-01-15-2" for another version on the same day.
export function nextVersion(day: string, existing: readonly string[]): string {
  const sameDay = existing.filter((version) => version === day || version.startsWith(`${day}-`));
  return sameDay.length === 0 ? day : `${day}-${sameDay.length + 1}`;
}
