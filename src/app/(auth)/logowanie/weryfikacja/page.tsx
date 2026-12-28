import { AuthShell } from "@/components/auth/AuthShell";
import { TwoFactorForm } from "@/components/auth/TwoFactorForm";
import { PageHeading } from "@/components/ui/Heading";
import { authContent } from "@/content/pl/auth";
import { nextPathFrom } from "@/lib/auth/page-params";
import type { SearchParams } from "@/lib/search-params";
import { buildPageMetadata } from "@/lib/seo/metadata";

const { twoFactor: content } = authContent;

export const metadata = buildPageMetadata({
  title: content.metaTitle,
  description: content.heading,
  path: "/logowanie/weryfikacja",
  noindex: true,
});

type PageProps = { searchParams: Promise<SearchParams> };

export default async function TwoFactorPage({ searchParams }: PageProps) {
  const next = nextPathFrom(await searchParams, "/admin");
  return (
    <AuthShell active={null}>
      <PageHeading size="form">{content.heading}</PageHeading>
      <TwoFactorForm next={next} />
    </AuthShell>
  );
}
