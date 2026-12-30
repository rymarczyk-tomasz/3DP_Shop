import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const setCookie = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  headers: async () => request.headers,
  cookies: async () => ({ set: setCookie }),
}));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  updateTag: vi.fn(),
  refresh: vi.fn(),
}));

import { getMaintenanceForm } from "@/lib/admin/maintenance";
import { updateMaintenance } from "@/lib/admin/settings-actions";
import * as passwordCheck from "@/lib/auth/password-check";
import { db } from "@/lib/db";
import { fetchMaintenance, maintenanceKey } from "@/lib/settings/maintenance";
import { previewCookie } from "@/lib/shop-closed";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";

// The maintenance mode in the panel. What the proxy does with it is in tests/unit/shop-closed.test.ts.

const domain = "admin-maintenance.example.com";
const ip = "203.0.113.92";
const open = { previewKey: null, message: null };
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let others: (string | undefined)[];
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const clear = () => db.storeSetting.deleteMany({ where: { key: maintenanceKey } });

beforeAll(async () => {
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
  await db.auditLog.deleteMany({ where: { ip } });
  await removeUsers(`@${domain}`);
});

beforeEach(async () => {
  await clear();
  await db.auditLog.deleteMany({ where: { ip } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  setCookie.mockClear();
  actAs(admin.cookie);
});

const save = async (active: boolean, message = "") =>
  updateMaintenance({
    version: (await getMaintenanceForm()).version,
    maintenance: { active, message },
  });

describe("the maintenance mode", () => {
  it("is off until it is turned on", async () => {
    await expect(fetchMaintenance()).resolves.toEqual(open);
    await expect(getMaintenanceForm()).resolves.toMatchObject({
      values: { active: false, message: "" },
      previewUrl: null,
    });
  });

  it("closes the shop with a key, lets the admin in and keeps the key out of the log", async () => {
    await expect(save(true, "Wracamy w poniedziałek.")).resolves.toMatchObject({ ok: true });
    const { previewKey, message } = await fetchMaintenance();
    expect(message).toBe("Wracamy w poniedziałek.");
    expect(previewKey).toMatch(/^[0-9a-f]{64}$/);
    expect((await getMaintenanceForm()).previewUrl).toContain(`/?podglad=${previewKey}`);
    const { name, value } = previewCookie(previewKey!);
    expect(setCookie).toHaveBeenCalledWith(name, value, expect.objectContaining({ maxAge: 28800 }));

    const log = await db.auditLog.findMany({ where: { ip } });
    expect(log).toMatchObject([
      { action: "maintenance.update", before: { active: false }, after: { active: true } },
    ]);
    expect(JSON.stringify(log)).not.toContain(previewKey);
  });

  it("keeps the preview links with a new text and ends them at the next closing", async () => {
    await save(true);
    const first = (await fetchMaintenance()).previewKey;
    await save(true, "Nowy tekst");
    await expect(fetchMaintenance()).resolves.toEqual({ previewKey: first, message: "Nowy tekst" });
    await save(false, "Nowy tekst");
    await expect(fetchMaintenance()).resolves.toEqual({ previewKey: null, message: "Nowy tekst" });
    await save(true);
    expect((await fetchMaintenance()).previewKey).not.toBe(first);
  });

  it("refuses a form opened before another save", async () => {
    const { version } = await getMaintenanceForm();
    await save(true);
    await expect(
      updateMaintenance({ version, maintenance: { active: false, message: "" } }),
    ).resolves.toEqual({ ok: false, error: "settings_changed" });
    expect((await fetchMaintenance()).previewKey).not.toBeNull();
  });

  it("refuses everyone but an admin with 2FA", async () => {
    const { version } = await getMaintenanceForm();
    for (const cookie of others) {
      actAs(cookie);
      await expect(
        updateMaintenance({ version, maintenance: { active: true, message: "" } }),
      ).resolves.toEqual({ ok: false, error: "unauthorized" });
    }
    await expect(fetchMaintenance()).resolves.toEqual(open);
    expect(setCookie).not.toHaveBeenCalled();
  });
});
