import { UnsubscribeRequestForm } from "@/components/newsletter/UnsubscribeRequestForm";
import { ContentShell } from "@/components/shop/ContentPage";
import { TextLink } from "@/components/ui/TextLink";
import { accountPaths } from "@/content/pl/account";
import { newsletterContent } from "@/content/pl/newsletter";
import { legalPageMetadata } from "@/lib/seo/metadata";

const { request: content } = newsletterContent;

export const metadata = legalPageMetadata(content);

export default function NewsletterPage() {
  return (
    <ContentShell path={content.path} title={content.title}>
      <p>{content.intro}</p>
      <UnsubscribeRequestForm />
      <div>
        <p className="text-muted">{content.account}</p>
        <TextLink href={accountPaths.settings}>{content.accountLink}</TextLink>
      </div>
    </ContentShell>
  );
}
