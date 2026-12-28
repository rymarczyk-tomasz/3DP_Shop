import { Download, Monitor } from "lucide-react";
import { DeleteAccountRequestForm } from "@/components/account/DeleteAccount";
import {
  EmailChangeForm,
  NewsletterSwitch,
  PasswordForm,
  SignOutEverywhereButton,
  UnlinkGoogleButton,
} from "@/components/account/SettingsForms";
import { ButtonLink, buttonStyles } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Heading";
import { SectionCard } from "@/components/ui/SectionCard";
import { accountContent, accountPaths } from "@/content/pl/account";
import { Role } from "@/generated/prisma/enums";
import { credentialProviderId } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { formatDateTimePL } from "@/lib/dates";
import { db } from "@/lib/db";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { settings: text } = accountContent;

export const metadata = privatePageMetadata(text.metaTitle);

export default async function AccountSettingsPage() {
  const { user, session } = await requireUser(accountPaths.settings);
  const [profile, accounts, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { email: true, marketingConsent: true, role: true },
    }),
    db.account.findMany({
      where: { userId: user.id },
      select: { id: true, providerId: true, password: true },
    }),
    db.session.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      orderBy: { updatedAt: "desc" },
      select: { id: true, userAgent: true, updatedAt: true },
    }),
  ]);
  const hasPassword = accounts.some(
    (account) => account.providerId === credentialProviderId && account.password,
  );
  const google = accounts.find((account) => account.providerId === "google");

  return (
    <div className="space-y-5">
      <PageHeading>{text.heading}</PageHeading>

      <SectionCard title={text.password.heading}>
        {hasPassword ? (
          <PasswordForm />
        ) : (
          <div className="space-y-3">
            <p>{text.password.googleOnly}</p>
            <ButtonLink href="/reset-hasla" variant="secondary">
              {text.password.setLink}
            </ButtonLink>
          </div>
        )}
      </SectionCard>

      <SectionCard title={text.email.heading}>
        <p className="text-muted break-words">{text.email.current(profile.email)}</p>
        {profile.role === Role.ADMIN ? (
          <p>{text.email.admin}</p>
        ) : (
          <EmailChangeForm hasPassword={hasPassword} />
        )}
      </SectionCard>

      <SectionCard title={text.newsletter.heading}>
        <NewsletterSwitch initial={profile.marketingConsent} />
      </SectionCard>

      {profile.role !== Role.ADMIN && (
        <SectionCard title={text.google.heading}>
          <p>{google ? text.google.linked : text.google.notLinked}</p>
          {google && <UnlinkGoogleButton accountId={google.id} />}
        </SectionCard>
      )}

      <SectionCard title={text.sessions.heading}>
        <ul className="space-y-2">
          {sessions.map((item) => (
            <li key={item.id} className="flex items-start gap-3 rounded-option bg-bg p-3">
              <Monitor aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
              <span className="min-w-0">
                <span className="block font-semibold">
                  {item.userAgent ?? text.sessions.unknown}
                  {item.id === session.id && (
                    <span className="font-normal text-muted"> · {text.sessions.current}</span>
                  )}
                </span>
                <span className="block text-sm text-muted">
                  {text.sessions.lastActive(formatDateTimePL(item.updatedAt))}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <SignOutEverywhereButton />
      </SectionCard>

      <SectionCard title={text.export.heading}>
        <p>{text.export.text}</p>
        <a href="/api/konto/eksport" download className={buttonStyles({ variant: "secondary" })}>
          <Download aria-hidden className="size-5" />
          {text.export.button}
        </a>
      </SectionCard>

      <SectionCard title={text.remove.heading}>
        <p>{text.remove.text}</p>
        {profile.role === Role.ADMIN ? (
          <p className="text-muted">{text.remove.blockers.admin}</p>
        ) : (
          <DeleteAccountRequestForm hasPassword={hasPassword} />
        )}
      </SectionCard>
    </div>
  );
}
