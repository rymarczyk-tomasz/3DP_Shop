import type { Metadata } from "next";
import { DeleteAccountConfirmButton } from "@/components/account/DeleteAccount";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { accountContent, accountPaths } from "@/content/pl/account";
import { isDeletionToken } from "@/lib/account/delete-account";
import { firstParam } from "@/lib/auth/page-params";
import { requireUser } from "@/lib/auth/session";

const { remove: text } = accountContent.settings;

// The token is in the URL: never passed on as a referrer (next.config.ts), never indexed.
export const metadata: Metadata = {
  title: { absolute: text.confirmMetaTitle },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Opening the e-mail link deletes nothing (inboxes preview links); only the button does. A
// visitor without a session signs in first and comes back here with the same token.
export default async function DeleteAccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const token = firstParam(await searchParams, "token");
  const returnTo = isDeletionToken(token)
    ? `${accountPaths.deleteConfirm}?token=${token}`
    : accountPaths.deleteConfirm;
  const { user } = await requireUser(returnTo);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[32px] uppercase md:text-5xl">{text.confirmHeading}</h1>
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
