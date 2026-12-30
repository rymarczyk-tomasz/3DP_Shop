import type { Metadata } from "next";
import { MaintenanceForm } from "@/components/admin/settings/MaintenanceForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { maintenanceFormContent } from "@/content/pl/maintenance-form";
import { getMaintenanceForm } from "@/lib/admin/maintenance";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(maintenanceFormContent.title) },
};

export default async function AdminMaintenancePage() {
  await requireAdmin(adminPaths.maintenance);
  return <MaintenanceForm {...await getMaintenanceForm()} />;
}
