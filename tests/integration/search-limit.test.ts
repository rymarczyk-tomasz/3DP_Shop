import { afterAll, beforeAll, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

import { isSearchAllowed, searchesPerIp } from "@/lib/catalog/search-limit";
import { db } from "@/lib/db";

const clean = () => db.rateLimit.deleteMany({ where: { key: { startsWith: "search:" } } });
beforeAll(clean);
afterAll(clean);

it("stops one address that searches like a script, without keeping the address", async () => {
  request.headers = new Headers({ "x-forwarded-for": "203.0.113.90" });
  expect(await isSearchAllowed()).toBe(true);
  const [row] = await db.rateLimit.findMany({ where: { key: { startsWith: "search:" } } });
  expect(row?.key).not.toContain("203.0.113.90");
  await db.rateLimit.updateMany({
    where: { key: row!.key },
    data: { count: searchesPerIp.limit },
  });
  expect(await isSearchAllowed()).toBe(false);
  request.headers = new Headers({ "x-forwarded-for": "203.0.113.91" });
  expect(await isSearchAllowed()).toBe(true);
});
