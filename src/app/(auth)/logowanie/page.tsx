import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { SignInForm } from "@/components/auth/SignInForm";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { authContent } from "@/content/pl/auth";
import { isGoogleSignInEnabled } from "@/lib/auth/google";
import { firstParam, nextPathFrom } from "@/lib/auth/page-params";
import { getSession } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";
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
  const error = firstParam(params, "error");
  if (error === "account_not_linked")
    return { tone: "error" as const, text: content.accountNotLinked };
  if (error) return { tone: "error" as const, text: content.googleFailed };
  if (firstParam(params, "zweryfikowano"))
    return { tone: "success" as const, text: content.verified };
  if (firstParam(params, "haslo"))
    return { tone: "success" as const, text: content.passwordChanged };
  if (firstParam(params, "wygasla")) return { tone: "info" as const, text: content.sessionExpired };
  return null;
}

export default async function SignInPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const next = nextPathFrom(params);
  if (await getSession()) redirect(next);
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
