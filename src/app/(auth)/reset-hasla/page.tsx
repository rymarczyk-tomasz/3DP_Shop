import { AuthHeading, AuthShell } from "@/components/auth/AuthShell";
import { RequestResetForm } from "@/components/auth/PasswordResetForms";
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
      <AuthHeading>{content.heading}</AuthHeading>
      <RequestResetForm />
    </AuthShell>
  );
}
