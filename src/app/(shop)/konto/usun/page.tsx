import type { Metadata } from "next";
import { DeleteAccountConfirmButton } from "@/components/account/DeleteAccount";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { accountContent, accountPaths } from "@/content/pl/account";
import { isDeletionToken } from "@/lib/account/deletion-token";
import { firstParam } from "@/lib/auth/page-params";
import { requireUser } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { remove: text } = accountContent.settings;

// The token is in the URL: never passed on as a referrer (next.config.ts), never indexed.
export const metadata: Metadata = {
  ...privatePageMetadata(text.confirmMetaTitle),
  referrer: "no-referrer",
};

// Opening the e-mail link deletes nothing (inboxes preview links); only the button does. A
// visitor without a session signs in first and comes back here with the same token.
export default async function DeleteAccountPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const token = firstParam(await searchParams, "token");
  const returnTo = isDeletionToken(token)
    ? `${accountPaths.deleteConfirm}?token=${token}`
    : accountPaths.deleteConfirm;
  const { user } = await requireUser(returnTo);

  return (
    <div className="space-y-5">
      <PageHeading>{text.confirmHeading}</PageHeading>
      <Card className="space-y-4">
        {isDeletionToken(token) ? (
          <>
            <p className="break-words">{text.confirmText(user.email)}</p>
            <div className="flex flex-wrap items-start gap-3">
              <DeleteAccountConfirmButton token={token} />
              <ButtonLink href={accountPaths.settings} variant="secondary">
                {text.cancel}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <p>{text.invalidToken}</p>
            <ButtonLink href={accountPaths.settings} variant="secondary">
              {accountContent.settings.heading}
            </ButtonLink>
          </>
        )}
      </Card>
    </div>
  );
}
