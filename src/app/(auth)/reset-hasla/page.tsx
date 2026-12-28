import { AuthShell } from "@/components/auth/AuthShell";
import { RequestResetForm } from "@/components/auth/PasswordResetForms";
import { PageHeading } from "@/components/ui/Heading";
import { authContent } from "@/content/pl/auth";
import { buildPageMetadata } from "@/lib/seo/metadata";

const { reset: content } = authContent;

export const metadata = buildPageMetadata({
  title: content.metaTitle,
  description: content.heading,
  path: "/reset-hasla",
  noindex: true,
});

export default function RequestResetPage() {
  return (
    <AuthShell active={null}>
      <PageHeading size="form">{content.heading}</PageHeading>
      <RequestResetForm />
    </AuthShell>
  );
}
