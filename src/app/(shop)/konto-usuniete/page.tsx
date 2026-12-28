import { SessionRefresh } from "@/components/account/SessionRefresh";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { accountContent } from "@/content/pl/account";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { remove: text } = accountContent.settings;

export const metadata = privatePageMetadata(text.deletedMetaTitle);

// Shown after the account is gone, so it sits outside /konto, which needs a session.
export default function AccountDeletedPage() {
  return (
    <div className="page-shell py-8">
      <SessionRefresh />
      <Card className="mx-auto max-w-2xl space-y-4">
        <PageHeading>{text.deletedHeading}</PageHeading>
        <p>{text.deletedText}</p>
        <ButtonLink href="/">{text.backToShop}</ButtonLink>
      </Card>
    </div>
  );
}
