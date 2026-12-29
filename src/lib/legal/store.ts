import { LegalDocumentKind } from "@/generated/prisma/enums";
import { db, type DbClient } from "@/lib/db";
import { readRichText } from "@/lib/rich-text/clean";
import type { RichText } from "@/lib/types/rich-text";
import { templateVersion } from "./documents";

const newest = { publishedAt: "desc" } as const;

export type PublishedDocument = {
  version: string;
  // ISO, because the page reads it through the cache.
  publishedAt: string;
  content: RichText;
};

// The version in force, or null before the first one.
export async function fetchLegalDocument(
  kind: LegalDocumentKind,
): Promise<PublishedDocument | null> {
  const row = await db.legalDocumentVersion.findFirst({ where: { kind }, orderBy: newest });
  const content = row && readRichText(row.content).text;
  if (!row || !content) return null;
  return { version: row.version, publishedAt: row.publishedAt.toISOString(), content };
}

export type AcceptedVersions = { terms: string; privacy: string };

// What a customer accepts right now, for Consent, Order and the checkout form.
export async function currentLegalVersions(client: DbClient = db): Promise<AcceptedVersions> {
  const versionOf = async (kind: LegalDocumentKind) => {
    const row = await client.legalDocumentVersion.findFirst({
      where: { kind },
      orderBy: newest,
      select: { version: true },
    });
    return row?.version ?? templateVersion;
  };
  return {
    terms: await versionOf(LegalDocumentKind.TERMS),
    privacy: await versionOf(LegalDocumentKind.PRIVACY),
  };
}
