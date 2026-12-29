import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), ...cache }));

import { getHomeHeroForm } from "@/lib/admin/home-hero";
import { updateHomeHero } from "@/lib/admin/settings-actions";
import * as passwordCheck from "@/lib/auth/password-check";
import { db } from "@/lib/db";
import { removeUnusedMedia, storeImage, unusedMediaMs } from "@/lib/media/media-files";
import { mediaKeyOf } from "@/lib/media/media-url";
import { defaultHomeHero, homeHeroKey } from "@/lib/settings/home-hero";
import { fetchHomeHero } from "@/lib/settings/home-hero-store";
import type { PublicMediaFolder } from "@/lib/storage";
import type { HomeHeroFormInput } from "@/lib/validation/home-hero-form";
import { homeHeroInput } from "../helpers/home-hero-form";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

// Stage 14d: the first card of the home page. The setting belongs to the whole test database, so
// it is put back at the end.

const domain = "admin-home-hero.example.com";
const ip = "203.0.113.91";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let others: (string | undefined)[];
let former: Awaited<ReturnType<typeof db.storeSetting.findUnique>>;
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const clear = () => db.storeSetting.deleteMany({ where: { key: homeHeroKey } });

beforeAll(async () => {
  former = await db.storeSetting.findUnique({ where: { key: homeHeroKey } });
  await removeUsers(`@${domain}`);
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  others = [
    undefined,
    (await signedInCustomer()).cookie,
    (await signedInAdmin({ twoFactor: false })).cookie,
  ];
});

afterAll(async () => {
  await clear();
  if (former) {
    await db.storeSetting.create({ data: { key: former.key, value: former.value as object } });
  }
  await db.mediaFile.deleteMany({ where: { key: { startsWith: "home/" } } });
  await db.auditLog.deleteMany({ where: { ip } });
  await removeUsers(`@${domain}`);
});

beforeEach(async () => {
  await clear();
  await db.auditLog.deleteMany({ where: { ip } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  cache.updateTag.mockClear();
  actAs(admin.cookie);
});

const save = async (changes: Partial<HomeHeroFormInput> = {}) =>
  updateHomeHero({ version: (await getHomeHeroForm()).version, hero: homeHeroInput(changes) });

async function newPhoto(folder: PublicMediaFolder = "home") {
  const bytes = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#2288ee" },
  })
    .jpeg()
    .toBuffer();
  return (await storeImage(bytes, folder, { actorId: admin.userId, ip })).url;
}

describe("the first card of the home page", () => {
  it("shows the texts from the code until something is saved", async () => {
    await expect(fetchHomeHero()).resolves.toEqual(defaultHomeHero);
    await expect(getHomeHeroForm()).resolves.toMatchObject({
      values: { headline: defaultHomeHero.headline, photoUrl: "" },
    });
  });

  it("saves, refreshes the shop and writes the audit log without the texts", async () => {
    const photoUrl = await newPhoto();
    await db.auditLog.deleteMany({ where: { ip } });
    await expect(save({ photoUrl, photoAlt: "Uchwyt w szafie" })).resolves.toMatchObject({
      ok: true,
    });
    await expect(fetchHomeHero()).resolves.toMatchObject({
      headline: "Nowe hasło.",
      secondary: null,
      photo: { url: photoUrl, alt: "Uchwyt w szafie" },
    });
    expect(cache.updateTag).toHaveBeenCalledWith("catalog");
    const [entry, ...rest] = await db.auditLog.findMany({ where: { ip } });
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({
      action: "home_hero.update",
      after: {
        changedFields: [
          "headline",
          "headlineAccent",
          "description",
          "primary",
          "secondary",
          "photo",
        ],
      },
    });
    expect(JSON.stringify(entry)).not.toContain("Nowe hasło.");
  });

  it("refuses a form opened before another save", async () => {
    const { version } = await getHomeHeroForm();
    await save({ headline: "Pierwszy zapis" });
    await expect(
      updateHomeHero({ version, hero: homeHeroInput({ headline: "Drugi zapis" }) }),
    ).resolves.toEqual({ ok: false, error: "settings_changed" });
    await expect(fetchHomeHero()).resolves.toMatchObject({ headline: "Pierwszy zapis" });
  });

  it("refuses everyone but an admin with 2FA", async () => {
    const { version } = await getHomeHeroForm();
    for (const cookie of others) {
      actAs(cookie);
      await expect(updateHomeHero({ version, hero: homeHeroInput() })).resolves.toEqual({
        ok: false,
        error: "unauthorized",
      });
    }
    await expect(fetchHomeHero()).resolves.toEqual(defaultHomeHero);
  });

  it("refuses links out of the shop and photos that are not its own", async () => {
    await expect(
      save({ primary: { label: "Zobacz", href: "https://example.com" } }),
    ).resolves.toEqual({ ok: false, error: "invalid_input" });
    const missing = { ok: false, error: "photo_missing" };
    for (const photoUrl of [
      "https://example.com/a.webp",
      `/media/home/${"0".repeat(32)}.webp`,
      await newPhoto("products"),
    ]) {
      await expect(save({ photoUrl, photoAlt: "Opis" })).resolves.toEqual(missing);
    }
  });

  it("keeps its photo from the retention job until another one replaces it", async () => {
    const later = new Date(Date.now() + 2 * unusedMediaMs);
    const photoUrl = await newPhoto();
    const files = () => db.mediaFile.count({ where: { key: mediaKeyOf(photoUrl)! } });
    await save({ photoUrl, photoAlt: "Opis" });
    await removeUnusedMedia(later);
    expect(await files()).toBe(1);
    await save();
    await removeUnusedMedia(later);
    expect(await files()).toBe(0);
  });
});
