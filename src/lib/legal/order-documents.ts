import { LegalDocumentKind } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { legalTemplates } from "@/lib/legal/documents";
import { readRichText } from "@/lib/rich-text/clean";
import type { CompanyDetails, ContactDetails } from "@/lib/settings/shop-details";
import { fetchShopDetails } from "@/lib/settings/shop-details-store";
import type { RichText } from "@/lib/types/rich-text";

// What the order confirmation carries on a durable medium: the terms the customer accepted, the
// withdrawal information of that day and the model form (docs/LEGAL-TODO.md, point 12).

export type OrderDocument = {
  title: string;
  version: string;
  publishedAt: Date;
  content: RichText;
};

export type OrderDocuments = {
  terms: OrderDocument | null;
  withdrawal: OrderDocument | null;
  // The seller of the model form. Without the company details there is nobody to address it to.
  seller: { company: CompanyDetails; contact: ContactDetails } | null;
};

export async function loadOrderDocuments(order: {
  id: string;
  termsVersion: string | null;
  createdAt: Date;
}): Promise<OrderDocuments> {
  const document = async (
    kind: LegalDocumentKind,
    where: { version: string } | { publishedAt: { lte: Date } },
  ): Promise<OrderDocument | null> => {
    const row = await db.legalDocumentVersion.findFirst({
      where: { kind, ...where },
      orderBy: { publishedAt: "desc" },
    });
    const content = row && readRichText(row.content).text;
    if (!row || !content) {
      // The e-mail goes out without it: an order must not wait for a document. The draft of the
      // shop is never sent instead, because the customer did not accept it.
      console.error(`Order ${order.id}: no published ${kind} for the confirmation e-mail`);
      return null;
    }
    const { version, publishedAt } = row;
    return { title: legalTemplates[kind].title, version, publishedAt, content };
  };

  const [terms, withdrawal, { company, contact }] = await Promise.all([
    document(LegalDocumentKind.TERMS, { version: order.termsVersion ?? "" }),
    // The order records no version of this one, so it is the version in force at that moment.
    document(LegalDocumentKind.RETURNS, { publishedAt: { lte: order.createdAt } }),
    fetchShopDetails(),
  ]);
  return { terms, withdrawal, seller: company && { company, contact } };
}
