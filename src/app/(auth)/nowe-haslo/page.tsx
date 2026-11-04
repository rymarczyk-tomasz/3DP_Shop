import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { NewPasswordForm } from "@/components/auth/PasswordResetForms";
import { authContent } from "@/content/pl/auth";
import { firstParam } from "@/lib/auth/page-params";
import { buildPageMetadata } from "@/lib/seo/metadata";

const { newPassword: content } = authContent;

export const metadata = {
  ...buildPageMetadata({
    title: content.metaTitle,
    description: content.heading,
    path: "/nowe-haslo",
    noindex: true,
  }),
  // The token is in the address: no referrer to other sites.
  referrer: "no-referrer" as const,
};

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function NewPasswordPage({ searchParams }: PageProps) {
  const params = await searchParams;
  // Better Auth sends ?error=INVALID_TOKEN for an expired or used link.
  const token = firstParam(params, "error") ? null : (firstParam(params, "token") ?? null);

  return (
    <AuthShell active={null}>
      <AuthHeading>{content.heading}</AuthHeading>
      <NewPasswordForm token={token} />
    </AuthShell>
  );
}
