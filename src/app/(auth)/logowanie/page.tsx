import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { SignInForm } from "@/components/auth/SignInForm";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { authContent } from "@/content/pl/auth";
import { isGoogleSignInEnabled } from "@/lib/auth/google";
import { nextPathFrom } from "@/lib/auth/page-params";
import { checkAdmin } from "@/lib/auth/session";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { buildPageMetadata } from "@/lib/seo/metadata";

const { signIn: content } = authContent;

export const metadata = buildPageMetadata({
  title: content.metaTitle,
  description: content.heading,
  path: "/logowanie",
  noindex: true,
});

type PageProps = { searchParams: Promise<SearchParams> };

function noticeFor(params: SearchParams) {
  const error = firstValue(params.error);
  if (error === "account_not_linked")
    return { tone: "error" as const, text: content.accountNotLinked };
  if (error) return { tone: "error" as const, text: content.googleFailed };
  if (firstValue(params.zweryfikowano)) return { tone: "success" as const, text: content.verified };
  if (firstValue(params.haslo)) return { tone: "success" as const, text: content.passwordChanged };
  if (firstValue(params.wygasla)) return { tone: "info" as const, text: content.sessionExpired };
  return null;
}

export default async function SignInPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const next = nextPathFrom(params);
  // An admin past the 8 hours of the panel still holds a valid session. Sent on, the panel would
  // send them straight back here, without end, so checkAdmin() ends that session and the form shows.
  const { access, session } = await checkAdmin(next);
  if (session && access !== "expired") redirect(next);
  const notice = noticeFor(params);

  return (
    <AuthShell active="signIn">
      <PageHeading size="form">{content.heading}</PageHeading>
      {notice && <FormAlert tone={notice.tone}>{notice.text}</FormAlert>}
      <SignInForm next={next} />
      {isGoogleSignInEnabled() && (
        <>
          <OrDivider />
          <GoogleButton next={next} />
        </>
      )}
    </AuthShell>
  );
}
