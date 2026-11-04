import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { TwoFactorForm } from "@/components/auth/TwoFactorForm";
import { authContent } from "@/content/pl/auth";
import { nextPathFrom } from "@/lib/auth/page-params";
import { buildPageMetadata } from "@/lib/seo/metadata";

const { twoFactor: content } = authContent;

export const metadata = buildPageMetadata({
  title: content.metaTitle,
  description: content.heading,
  path: "/logowanie/weryfikacja",
  noindex: true,
});

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TwoFactorPage({ searchParams }: PageProps) {
  const next = nextPathFrom(await searchParams, "/admin");
  return (
    <AuthShell active={null}>
      <AuthHeading>{content.heading}</AuthHeading>
      <TwoFactorForm next={next} />
    </AuthShell>
  );
}
