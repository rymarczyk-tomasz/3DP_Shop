import type { Metadata } from "next";
import { BankAccountForm } from "@/components/admin/settings/BankAccountForm";
import { SettingsPage } from "@/components/admin/settings/SettingsPage";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { settingsFormContent } from "@/content/pl/settings-form";
import { getBankAccount } from "@/lib/admin/settings";
import { requireAdmin } from "@/lib/auth/session";

const { title } = settingsFormContent.bank;

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(title) } };

export default async function AdminBankAccountPage() {
  await requireAdmin(adminPaths.bankAccount);
  return (
    <SettingsPage title={title}>
      <BankAccountForm {...await getBankAccount()} />
    </SettingsPage>
  );
}
