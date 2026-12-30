import { fetchMaintenance } from "@/lib/settings/maintenance";
import { readClosedKey } from "@/lib/shop-closed";

// Whether the shop is closed, by the server (SHOP_CLOSED_KEY, which wins) or in the panel. The proxy
// asks before every page, so the answer from the database is kept for a moment.

export const closedKeyCacheMs = 2_000;

let known: { key: string | null; until: number } = { key: null, until: 0 };
let reading: Promise<string | null> | null = null;

async function readMaintenanceKey(): Promise<string | null> {
  let { key } = known;
  try {
    key = (await fetchMaintenance()).previewKey;
  } catch {
    // Pages from the cache still work without the database, so the last answer stands.
    console.error("The maintenance mode could not be read");
  }
  known = { key, until: Date.now() + closedKeyCacheMs };
  return key;
}

export async function findClosedKey(): Promise<string | null> {
  const serverKey = readClosedKey();
  if (serverKey) return serverKey;
  if (Date.now() < known.until) return known.key;
  reading ??= readMaintenanceKey().finally(() => {
    reading = null;
  });
  return reading;
}
