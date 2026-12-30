import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/settings/SettingsForm";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { TextLink } from "@/components/ui/TextLink";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { maintenanceFormContent } from "@/content/pl/maintenance-form";
import { adminReviewsContent } from "@/content/pl/admin-reviews";
import { settingsFormContent } from "@/content/pl/settings-form";
import { listLegalDocuments } from "@/lib/admin/legal-documents";
import { accountEnding, getBankAccount, getSettingsForm } from "@/lib/admin/settings";
import { requireAdmin } from "@/lib/auth/session";
import { legalSlug, legalTemplates } from "@/lib/legal/documents";
import { fetchMaintenance } from "@/lib/settings/maintenance";
import { fetchReviewSettings } from "@/lib/settings/reviews";

const { title, links, adminEmail } = settingsFormContent;
const { settings: reviewsTexts } = adminReviewsContent;

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(title) } };

export default async function AdminSettingsPage() {
  const { user } = await requireAdmin(adminPaths.settings);
  const [settings, { account }, documents, { previewKey }, reviews] = await Promise.all([
    getSettingsForm(),
    getBankAccount(),
    listLegalDocuments(),
    fetchMaintenance(),
    fetchReviewSettings(),
  ]);
  return (
    <SettingsForm {...settings}>
      <SectionCard title={links.homeTitle}>
        <p className="text-muted">{links.homeText}</p>
        <ButtonLink href={adminPaths.homeHero} variant="secondary" size="sm" className="self-start">
          {links.homeOpen}
        </ButtonLink>
      </SectionCard>
      <SectionCard title={links.bankTitle}>
        <p className={account ? "text-muted" : "text-danger"}>
          {account ? links.bankReady(accountEnding(account.accountNumber)) : links.bankMissing}
        </p>
        <ButtonLink
          href={adminPaths.bankAccount}
          variant="secondary"
          size="sm"
          className="self-start"
        >
          {links.bankOpen}
        </ButtonLink>
      </SectionCard>
      <SectionCard title={links.documentsTitle}>
        <ul>
          {documents.map(({ kind, version, hasDraft }) => (
            <li key={kind} className="flex flex-wrap items-center gap-x-3">
              <TextLink
                href={`${adminPaths.legalDocuments}/${legalSlug(kind)}`}
                className="mr-auto"
              >
                {legalTemplates[kind].title}
              </TextLink>
              {hasDraft && <Badge tone="info">{links.documentDraft}</Badge>}
              <Badge tone={version ? "success" : "neutral"}>
                {version ? links.documentPublished(version) : links.documentTemplate}
              </Badge>
            </li>
          ))}
        </ul>
      </SectionCard>
      <SectionCard title={links.emailTitle}>
        <p className="wrap-anywhere text-muted">{adminEmail.current(user.email)}</p>
        <ButtonLink
          href={adminPaths.adminEmail}
          variant="secondary"
          size="sm"
          className="self-start"
        >
          {links.emailOpen}
        </ButtonLink>
      </SectionCard>
      <SectionCard title={maintenanceFormContent.title}>
        <p className={previewKey ? "text-danger" : "text-muted"}>
          {previewKey ? maintenanceFormContent.card.on : maintenanceFormContent.card.off}
        </p>
        <ButtonLink
          href={adminPaths.maintenance}
          variant="secondary"
          size="sm"
          className="self-start"
        >
          {maintenanceFormContent.card.open}
        </ButtonLink>
      </SectionCard>
      <SectionCard title={reviewsTexts.title}>
        <p className="text-muted">
          {reviews.enabledSince ? reviewsTexts.card.on : reviewsTexts.card.off}{" "}
          {reviews.collectConsent ? reviewsTexts.card.consentOn : reviewsTexts.card.consentOff}
        </p>
        <ButtonLink
          href={adminPaths.reviewsSettings}
          variant="secondary"
          size="sm"
          className="self-start"
        >
          {reviewsTexts.card.open}
        </ButtonLink>
      </SectionCard>
    </SettingsForm>
  );
}
