import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/consent/route";
import { consentVersion, parseConsent } from "@/lib/analytics/consent";
import { db } from "@/lib/db";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));

const version = consentVersion({ provider: "ga4", measurementId: "G-TEST1234" });
const ids = new Set<string>();
const savedChoice = () => parseConsent(jar.get("__Host-consent"));

const clearLimits = () => db.rateLimit.deleteMany({ where: { key: { startsWith: "consent:" } } });

beforeEach(async () => {
  jar.clear();
  await clearLimits();
  vi.stubEnv("GA4_MEASUREMENT_ID", "G-TEST1234");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await clearLimits();
  await db.consent.deleteMany({ where: { anonymousId: { in: [...ids] } } });
});

async function choose(body: unknown, { site = "same-origin" } = {}) {
  const response = await POST(
    new Request("http://localhost:3000/api/consent", {
      method: "POST",
      headers: { "sec-fetch-site": site, "x-forwarded-for": "203.0.113.90" },
      body: JSON.stringify(body),
    }),
  );
  const id = savedChoice()?.id;
  if (id) ids.add(id);
  return { status: response.status, body: (await response.json()) as unknown };
}

describe("POST /api/consent", () => {
  it("records a refusal, a consent and its withdrawal under one random id", async () => {
    for (const granted of [false, true, false]) {
      expect((await choose({ version, granted })).status).toBe(200);
      expect(savedChoice()).toMatchObject({ version, granted });
    }
    const { id } = savedChoice()!;
    const rows = await db.consent.findMany({
      where: { anonymousId: id },
      orderBy: { createdAt: "asc" },
    });
    expect(rows.map(({ granted }) => granted)).toEqual([false, true, false]);
    // Nothing in the row points at a person.
    expect(rows[1]).toMatchObject({
      type: "COOKIES_ANALYTICS",
      documentVersion: version,
      source: "cookie-banner",
      userId: null,
      orderId: null,
      emailHmac: null,
    });
  });

  it("saves nothing from another site, for another question or with other input", async () => {
    expect((await choose({ version, granted: true }, { site: "cross-site" })).status).toBe(403);
    expect((await choose({ version: "old-ga4", granted: true })).status).toBe(409);
    expect((await choose({ version, granted: "yes" })).status).toBe(400);
    expect(jar.size).toBe(0);
  });

  it("does not exist while the shop has no analytics", async () => {
    vi.stubEnv("GA4_MEASUREMENT_ID", "");
    expect((await choose({ version, granted: true })).status).toBe(404);
  });

  it("limits one address", async () => {
    for (let i = 0; i < 30; i++) await choose({ version, granted: false });
    expect((await choose({ version, granted: false })).status).toBe(429);
  });
});
