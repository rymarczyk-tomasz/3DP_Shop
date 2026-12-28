import { CompanyDialog } from "@/components/account/CompanyDialog";
import { ProfileForm } from "@/components/account/ProfileForm";
import { SavedItemActions } from "@/components/account/SavedItemActions";
import { SavedItemCard, SavedItemList } from "@/components/account/SavedItemCard";
import { Card } from "@/components/ui/Card";
import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import { SectionCard } from "@/components/ui/SectionCard";
import { accountContent, accountPaths } from "@/content/pl/account";
import { listCompanies, savedItemLimit } from "@/lib/account/saved-data";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { details: content } = accountContent;

export const metadata = privatePageMetadata(content.metaTitle);

export default async function AccountDetailsPage() {
  const { user } = await requireUser(accountPaths.details);
  const [profile, companies] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { name: true, phone: true, email: true },
    }),
    listCompanies(user.id),
  ]);

  return (
    <div className="space-y-5">
      <PageHeading>{content.heading}</PageHeading>

      <Card className="space-y-4">
        <div className="space-y-1">
          <SectionHeading>{content.profileHeading}</SectionHeading>
          <p className="text-muted">{content.profileHint}</p>
        </div>
        <ProfileForm name={profile.name} phone={profile.phone} email={profile.email} />
      </Card>

      <SectionCard
        title={content.companiesHeading}
        aside={companies.length < savedItemLimit && <CompanyDialog />}
      >
        {companies.length === 0 ? (
          <p className="text-muted">{content.companiesEmpty}</p>
        ) : (
          <SavedItemList>
            {companies.map((company) => (
              <SavedItemCard
                key={company.id}
                title={company.companyName}
                isDefault={company.isDefault}
                actions={
                  <SavedItemActions
                    kind="company"
                    id={company.id}
                    isDefault={company.isDefault}
                    label={company.companyName}
                  >
                    <CompanyDialog company={company} />
                  </SavedItemActions>
                }
              >
                <p>
                  {content.nip} {company.nip}
                </p>
                <p className="text-muted">
                  {company.street}, {company.postalCode} {company.city}
                </p>
              </SavedItemCard>
            ))}
          </SavedItemList>
        )}
      </SectionCard>
    </div>
  );
}
