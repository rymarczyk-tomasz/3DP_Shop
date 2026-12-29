import type { Metadata } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { ContentPage, ContentShell } from "@/components/shop/ContentPage";
import { RichTextView } from "@/components/shop/RichText";
import { legalContent } from "@/content/pl/legal";
import type { LegalDocumentKind } from "@/generated/prisma/enums";
import { getLegalDocument } from "@/lib/catalog/cached";
import { formatDatePL } from "@/lib/dates";
import { legalTemplates } from "@/lib/legal/documents";
import { legalPageMetadata } from "@/lib/seo/metadata";

// The published version of a legal text, or its template until there is one. The build has no
// database, so these pages wait for a request.

// Search engines get the final text only.
export async function legalDocumentMetadata(kind: LegalDocumentKind): Promise<Metadata> {
  await connection();
  const published = await getLegalDocument(kind);
  return legalPageMetadata(legalTemplates[kind], { noindex: published === null });
}

type LegalPageProps = {
  kind: LegalDocumentKind;
  // Below the text, also below the published one: a link or a button.
  children?: ReactNode;
};

export async function LegalPage({ kind, children }: LegalPageProps) {
  await connection();
  const template = legalTemplates[kind];
  const published = await getLegalDocument(kind);
  if (!published) return <ContentPage content={template}>{children}</ContentPage>;
  return (
    <ContentShell path={template.path} title={template.title}>
      <p className="text-sm text-muted">
        {legalContent.inForce(formatDatePL(new Date(published.publishedAt)))}
      </p>
      <RichTextView text={published.content} topHeading />
      {children}
    </ContentShell>
  );
}
