import type { Metadata } from "next";
import { ConfirmAdminEmail } from "@/components/admin/settings/AdminEmailForms";
import { SettingsPage } from "@/components/admin/settings/SettingsPage";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { settingsFormContent } from "@/content/pl/settings-form";
import { requireAdmin } from "@/lib/auth/session";

const { title } = settingsFormContent.adminEmail;

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(title) } };

// The link only opens this page, for an admin signed in with 2FA. The token is after "#", so only
// the browser knows it until the button sends it.
export default async function ConfirmAdminEmailPage() {
  await requireAdmin(adminPaths.adminEmailConfirm);
  return (
    <SettingsPage title={title}>
      <ConfirmAdminEmail />
    </SettingsPage>
  );
}
