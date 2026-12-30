import { randomBytes } from "node:crypto";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { checkSettingsVersion } from "@/lib/admin/settings-version";
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/seo/site";
import { fetchMaintenance, maintenanceKey, type Maintenance } from "@/lib/settings/maintenance";
import {
  lockSettingsForChange,
  settingsVersion,
  writeSetting,
} from "@/lib/settings/store-settings";
import { previewParam, readClosedKey } from "@/lib/shop-closed";
import type { AdminMaintenanceForm } from "@/lib/types/admin-settings";
import type { MaintenanceFormData } from "@/lib/validation/maintenance-form";

// Reading and saving /admin/ustawienia/tryb-serwisowy.

export async function getMaintenanceForm(): Promise<AdminMaintenanceForm> {
  const saved = await fetchMaintenance();
  return {
    version: settingsVersion(saved),
    values: { active: saved.previewKey !== null, message: saved.message ?? "" },
    previewUrl: saved.previewKey && absoluteUrl(`/?${previewParam}=${saved.previewKey}`),
    closedByServer: readClosedKey() !== null,
  };
}

export function saveMaintenance(
  version: string,
  { active, message }: MaintenanceFormData,
  actor: AuditActor,
): Promise<{ version: string; previewKey: string | null }> {
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const before = await fetchMaintenance(tx);
    checkSettingsVersion(before, version);
    const after: Maintenance = {
      // A new text alone does not end the previews.
      previewKey: active ? (before.previewKey ?? randomBytes(32).toString("hex")) : null,
      message,
    };
    await writeSetting(tx, maintenanceKey, after);
    // The key opens the closed shop, so it stays out of the log.
    await recordAudit(tx, actor, {
      action: "maintenance.update",
      entityType: "StoreSetting",
      entityId: maintenanceKey,
      before: { active: before.previewKey !== null },
      after: { active, messageChanged: before.message !== message },
    });
    return { version: settingsVersion(after), previewKey: after.previewKey };
  });
}
