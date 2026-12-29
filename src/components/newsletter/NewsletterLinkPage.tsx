import { NewsletterButton } from "@/components/newsletter/NewsletterButton";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { TextLink } from "@/components/ui/TextLink";
import { newsletterContent, newsletterPaths } from "@/content/pl/newsletter";

type NewsletterLinkPageProps = {
  purpose: "confirm" | "unsubscribe";
  token: string;
  // Whether the token is one of ours.
  valid: boolean;
};

// The page behind a link from an e-mail. Opening it changes nothing.
export function NewsletterLinkPage({ purpose, token, valid }: NewsletterLinkPageProps) {
  const text = newsletterContent[purpose];
  return (
    <div className="page-shell py-8">
      <Card className="mx-auto max-w-2xl space-y-5">
        <PageHeading size="form">{text.title}</PageHeading>
        {valid ? (
          <NewsletterButton purpose={purpose} token={token} />
        ) : (
          <>
            <p>{text.invalid}</p>
            {purpose === "unsubscribe" && (
              <TextLink href={newsletterPaths.request}>
                {newsletterContent.unsubscribe.newLink}
              </TextLink>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
