import type { Metadata } from "next";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { authContent } from "@/content/pl/auth";
import { Role } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/session";

const { account: content } = authContent;

export const metadata: Metadata = {
  title: { absolute: content.metaTitle },
  robots: { index: false, follow: false },
};

// Stage 8b fills the account panel; 8a only needs a place to land after sign-in.
export default async function AccountPage() {
  const { user } = await requireUser("/konto");

  return (
    <div className="page-shell py-8">
      <Card className="mx-auto max-w-2xl space-y-4">
        <h1 className="font-display text-[32px] uppercase md:text-5xl">{content.heading}</h1>
        <p className="text-lg">{content.hello(user.name)}</p>
        <p className="text-muted">{content.soon}</p>
        <div className="flex flex-wrap gap-3">
          {user.role === Role.ADMIN && <ButtonLink href="/admin">{content.adminLink}</ButtonLink>}
          <SignOutButton />
        </div>
      </Card>
    </div>
  );
}
