import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/shop/BackLink";
import { RichTextView } from "@/components/shop/RichText";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { settingsFormContent } from "@/content/pl/settings-form";
import { getLegalVersion } from "@/lib/admin/legal-documents";
import { requireAdmin } from "@/lib/auth/session";
import { formatDateTimePL } from "@/lib/dates";
import { legalKindOf, legalTemplates } from "@/lib/legal/documents";

const { document: content } = settingsFormContent;

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(content.versions) },
};

type VersionPageProps = { params: Promise<{ document: string; version: string }> };

// A published text, read only.
export default async function AdminLegalVersionPage({ params }: VersionPageProps) {
  const { document, version: id } = await params;
  await requireAdmin(adminPaths.settings);
  const kind = legalKindOf(document);
  const published = kind && (await getLegalVersion(kind, id));
  if (!published) notFound();
  const { title } = legalTemplates[kind];
  return (
    <div className="flex flex-col gap-5">
      <div>
        <BackLink href={`${adminPaths.legalDocuments}/${document}`} label={title} />
        <PageHeading size="panel">{content.versionTitle(title, published.version)}</PageHeading>
        <p className="mt-2 text-muted">{formatDateTimePL(published.publishedAt)}</p>
      </div>
      <Card className="max-w-3xl">
        <RichTextView text={published.content} />
      </Card>
    </div>
  );
}
