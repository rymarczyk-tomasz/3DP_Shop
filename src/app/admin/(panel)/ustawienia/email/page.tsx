import type { Metadata } from "next";
import { AdminEmailForm } from "@/components/admin/settings/AdminEmailForms";
import { SettingsPage } from "@/components/admin/settings/SettingsPage";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { settingsFormContent } from "@/content/pl/settings-form";
import { requireAdmin } from "@/lib/auth/session";

const { title } = settingsFormContent.adminEmail;

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(title) } };

export default async function AdminEmailPage() {
  const { user } = await requireAdmin(adminPaths.adminEmail);
  return (
    <SettingsPage title={title}>
      <AdminEmailForm currentEmail={user.email} />
    </SettingsPage>
  );
}
