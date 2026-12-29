import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { changedFields } from "@/lib/admin/catalog-save";
import { checkSettingsVersion } from "@/lib/admin/settings-version";
import { db } from "@/lib/db";
import { lockMediaFiles } from "@/lib/media/media-files";
import { homeHeroKey, homeMediaFolder, type HomeHero } from "@/lib/settings/home-hero";
import { fetchHomeHero } from "@/lib/settings/home-hero-store";
import {
  lockSettingsForChange,
  settingsVersion,
  writeSetting,
} from "@/lib/settings/store-settings";
import type { AdminHomeHeroForm } from "@/lib/types/admin-settings";

// Reading and saving /admin/ustawienia/strona-glowna.

export async function getHomeHeroForm(): Promise<AdminHomeHeroForm> {
  const hero = await fetchHomeHero();
  return {
    version: settingsVersion(hero),
    values: {
      headline: hero.headline,
      headlineAccent: hero.headlineAccent ?? "",
      description: hero.description,
      primary: hero.primary,
      secondary: hero.secondary ?? { label: "", href: "" },
      photoUrl: hero.photo?.url ?? "",
      photoAlt: hero.photo?.alt ?? "",
    },
  };
}

export function saveHomeHero(
  version: string,
  hero: HomeHero,
  actor: AuditActor,
): Promise<{ changed: true; version: string }> {
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const before = await fetchHomeHero(tx);
    checkSettingsVersion(before, version);
    const added = hero.photo && hero.photo.url !== before.photo?.url ? [hero.photo.url] : [];
    if (!(await lockMediaFiles(tx, added, homeMediaFolder))) {
      throw new AdminActionError<"photo_missing">("photo_missing");
    }
    await writeSetting(tx, homeHeroKey, hero);
    const after = await fetchHomeHero(tx);
    await recordAudit(tx, actor, {
      action: "home_hero.update",
      entityType: "StoreSetting",
      entityId: homeHeroKey,
      after: {
        changedFields: changedFields(Object.keys(after) as (keyof HomeHero)[], before, after),
      },
    });
    return { changed: true, version: settingsVersion(after) };
  });
}
