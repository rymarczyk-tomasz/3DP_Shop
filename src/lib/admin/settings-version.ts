import { AdminActionError } from "@/lib/admin/action";
import { settingsVersion } from "@/lib/settings/store-settings";

// Refuses a form that was opened before the settings changed, for example in another tab.
export function checkSettingsVersion(current: unknown, version: string): void {
  if (settingsVersion(current) !== version) {
    throw new AdminActionError<"settings_changed">("settings_changed");
  }
}
