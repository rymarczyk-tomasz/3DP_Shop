import type { Metadata } from "next";
import { SessionRefresh } from "@/components/account/SessionRefresh";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { accountContent } from "@/content/pl/account";

const { remove: text } = accountContent.settings;

export const metadata: Metadata = {
  title: { absolute: text.deletedMetaTitle },
  robots: { index: false, follow: false },
};

// Shown after the account is gone, so it sits outside /konto, which needs a session.
export default function AccountDeletedPage() {
  return (
    <div className="page-shell py-8">
      <SessionRefresh />
      <Card className="mx-auto max-w-2xl space-y-4">
        <h1 className="font-display text-[32px] uppercase md:text-5xl">{text.deletedHeading}</h1>
        <p>{text.deletedText}</p>
        <ButtonLink href="/">{text.backToShop}</ButtonLink>
      </Card>
    </div>
  );
}
