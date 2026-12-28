import type { Metadata } from "next";
import { ConfirmAdminEmail } from "@/components/admin/settings/AdminEmailForms";
import { SettingsPage } from "@/components/admin/settings/SettingsPage";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { settingsFormContent } from "@/content/pl/settings-form";
import { requireAdmin } from "@/lib/auth/session";
import { firstValue, type SearchParams } from "@/lib/search-params";

const { title } = settingsFormContent.adminEmail;

// The token is in the URL: never passed on as a referrer (also next.config.ts).
export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(title) },
  referrer: "no-referrer",
};

type ConfirmPageProps = { searchParams: Promise<SearchParams> };

// The link only opens this page. Without a session of the admin with 2FA it leads to the sign-in
// form and back, and the button checks the token.
export default async function ConfirmAdminEmailPage({ searchParams }: ConfirmPageProps) {
  const token = firstValue((await searchParams).token) ?? "";
  await requireAdmin(`${adminPaths.adminEmailConfirm}?token=${encodeURIComponent(token)}`);
  return (
    <SettingsPage title={title}>
      <ConfirmAdminEmail token={token} />
    </SettingsPage>
  );
}
