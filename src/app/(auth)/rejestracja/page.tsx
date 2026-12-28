import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { PageHeading } from "@/components/ui/Heading";
import { authContent } from "@/content/pl/auth";
import { isGoogleSignInEnabled } from "@/lib/auth/google";
import { getSession } from "@/lib/auth/session";
import { currentLegalVersions } from "@/lib/legal/store";
import { buildPageMetadata } from "@/lib/seo/metadata";

const { signUp: content } = authContent;

export const metadata = buildPageMetadata({
  title: content.metaTitle,
  description: content.heading,
  path: "/rejestracja",
  noindex: true,
});

export default async function SignUpPage() {
  if (await getSession()) redirect("/konto");

  return (
    <AuthShell active="signUp">
      <PageHeading size="form">{content.heading}</PageHeading>
      <SignUpForm legalVersions={await currentLegalVersions()} />
      {isGoogleSignInEnabled() && (
        <>
          <OrDivider />
          <GoogleButton next="/konto" />
          <p className="text-sm text-muted">{content.googleTerms}</p>
        </>
      )}
    </AuthShell>
  );
}
