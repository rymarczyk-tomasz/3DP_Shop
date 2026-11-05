import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { CompanyDialog } from "@/components/account/CompanyDialog";
import { ProfileForm } from "@/components/account/ProfileForm";
import { SavedItemActions } from "@/components/account/SavedItemActions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { accountContent, accountPaths } from "@/content/pl/account";
import { listCompanies, savedItemLimit } from "@/lib/account/saved-data";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

const { details: content, common } = accountContent;

export const metadata: Metadata = {
  title: { absolute: content.metaTitle },
  robots: { index: false, follow: false },
};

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
      <h1 className="font-display text-[32px] uppercase md:text-5xl">{content.heading}</h1>

      <Card className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-[28px] uppercase">{content.profileHeading}</h2>
          <p className="text-muted">{content.profileHint}</p>
        </div>
        <ProfileForm name={profile.name} phone={profile.phone} email={profile.email} />
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[28px] uppercase">{content.companiesHeading}</h2>
          {companies.length < savedItemLimit && (
            <CompanyDialog
              trigger={
                <Button size="sm">
                  <Plus aria-hidden className="size-4" />
                  {content.addCompany}
                </Button>
              }
            />
          )}
        </div>
        {companies.length === 0 ? (
          <p className="text-muted">{content.companiesEmpty}</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {companies.map((company) => (
              <li key={company.id} className="space-y-3 rounded-option bg-bg p-4">
                <div className="space-y-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {company.companyName}
                    {company.isDefault && <Badge>{common.default}</Badge>}
                  </p>
                  <p>
                    {content.nip} {company.nip}
                  </p>
                  <p className="text-muted">
                    {company.street}, {company.postalCode} {company.city}
                  </p>
                </div>
                <SavedItemActions
                  kind="company"
                  id={company.id}
                  isDefault={company.isDefault}
                  label={company.companyName}
                >
                  <CompanyDialog
                    company={company}
                    trigger={
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`${common.edit}: ${company.companyName}`}
                      >
                        {common.edit}
                      </Button>
                    }
                  />
                </SavedItemActions>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
