import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalDocumentForm } from "@/components/admin/settings/LegalDocumentForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { settingsFormContent } from "@/content/pl/settings-form";
import { getLegalForm } from "@/lib/admin/legal-documents";
import { requireAdmin } from "@/lib/auth/session";
import { legalKindOf } from "@/lib/legal/documents";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(settingsFormContent.links.documentsTitle) },
};

type DocumentPageProps = { params: Promise<{ document: string }> };

export default async function AdminLegalDocumentPage({ params }: DocumentPageProps) {
  const { document } = await params;
  const kind = legalKindOf(document);
  await requireAdmin(kind ? `${adminPaths.legalDocuments}/${document}` : adminPaths.settings);
  if (!kind) notFound();
  return <LegalDocumentForm {...await getLegalForm(kind)} />;
}
