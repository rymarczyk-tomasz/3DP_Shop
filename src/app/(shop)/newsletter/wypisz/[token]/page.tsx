import type { Metadata } from "next";
import { connection } from "next/server";
import { NewsletterLinkPage } from "@/components/newsletter/NewsletterLinkPage";
import { newsletterContent } from "@/content/pl/newsletter";
import { readUnsubscribeToken } from "@/lib/newsletter/links";
import { privatePageMetadata } from "@/lib/seo/metadata";

// The token is in the address: never passed on as a referrer (next.config.ts too), never indexed.
export const metadata: Metadata = {
  ...privatePageMetadata(newsletterContent.unsubscribe.metaTitle),
  referrer: "no-referrer",
};

type PageProps = { params: Promise<{ token: string }> };

// Opening the link changes nothing, because mail scanners open links too; only the button does.
export default async function UnsubscribeNewsletterPage({ params }: PageProps) {
  // Never kept in the page cache, and the policy of this page needs a fresh nonce.
  await connection();
  const { token } = await params;
  return (
    <NewsletterLinkPage
      purpose="unsubscribe"
      token={token}
      valid={readUnsubscribeToken(token) !== null}
    />
  );
}
