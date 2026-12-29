import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/gus/route";
import { clearCompanyCache } from "@/lib/company-lookup/lookup";
import { db } from "@/lib/db";
import { warsawDayKey } from "@/lib/warsaw-day";

const nip = "1234563218";
const found = {
  result: { subject: { name: "FIRMA", residenceAddress: "TESTOWA 1, 00-001 WARSZAWA" } },
};
let register = vi.fn<typeof fetch>();
let logged: string[] = [];

const removeLimits = () =>
  db.rateLimit.deleteMany({ where: { key: { startsWith: "company-lookup:" } } });

beforeEach(async () => {
  clearCompanyCache();
  await removeLimits();
  register = vi.fn<typeof fetch>(async () => Response.json(found));
  vi.stubEnv("COMPANY_LOOKUP_PROVIDER", "vat-register");
  vi.stubGlobal("fetch", register);
  logged = [];
  vi.spyOn(console, "error").mockImplementation((...parts) => {
    logged.push(parts.join(" "));
  });
});
afterEach(() => {
  vi.useRealTimers();
  expect(logged.join("\n")).not.toMatch(/\d{10}/);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(removeLimits);

async function ask(body: unknown, { ip = "203.0.113.70", site = "same-origin" } = {}) {
  const response = await POST(
    new Request("http://localhost:3000/api/gus", {
      method: "POST",
      headers: { "sec-fetch-site": site, "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as unknown };
}

describe("POST /api/gus", () => {
  it("gives the company and asks the register once for the same NIP", async () => {
    const answers = await Promise.all([ask({ nip: "123-456-32-18" }), ask({ nip })]);
    for (const answer of answers) {
      expect(answer).toEqual({
        status: 200,
        body: {
          company: {
            companyName: "FIRMA",
            address: { street: "TESTOWA 1", postalCode: "00-001", city: "WARSZAWA" },
          },
        },
      });
    }
    await ask({ nip });
    expect(register).toHaveBeenCalledTimes(1);
  });

  it("asks nobody about a wrong NIP or for another site", async () => {
    for (const body of [{ nip: "1234563219" }, { nip: "abc" }, {}, null]) {
      expect(await ask(body)).toEqual({ status: 400, body: { error: "invalid_nip" } });
    }
    expect((await ask({ nip }, { site: "cross-site" })).status).toBe(403);
    expect(register).not.toHaveBeenCalled();
  });

  it("remembers an unknown company, but not a failure", async () => {
    register.mockImplementation(async () => Response.json({ result: { subject: null } }));
    expect((await ask({ nip })).status).toBe(404);
    expect((await ask({ nip })).body).toEqual({ error: "not_found" });
    expect(register).toHaveBeenCalledTimes(1);

    const other = "5260001246";
    register.mockRejectedValueOnce(new DOMException(`timed out for ${other}`, "TimeoutError"));
    expect(await ask({ nip: other })).toEqual({ status: 503, body: { error: "unavailable" } });
    register.mockImplementation(async () => Response.json(found));

    // The register rests for a minute, but what is remembered is still answered.
    expect((await ask({ nip: other })).status).toBe(503);
    expect((await ask({ nip })).status).toBe(404);
    expect(register).toHaveBeenCalledTimes(2);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 });
    expect((await ask({ nip: other })).status).toBe(200);
  });

  it("forgets the company after a day, also when nobody asks", async () => {
    const timers = vi.spyOn(globalThis, "setTimeout");
    await ask({ nip });
    const [forget] = timers.mock.calls.find(([, ms]) => ms === 24 * 60 * 60 * 1000)!;
    (forget as () => void)();
    await ask({ nip });
    expect(register).toHaveBeenCalledTimes(2);
  });

  it("limits one address, and stops before the limit of the register", async () => {
    for (let i = 0; i < 10; i++) await ask({ nip });
    expect(await ask({ nip })).toEqual({ status: 429, body: { error: "rate_limited" } });
    expect((await ask({ nip }, { ip: "203.0.113.71" })).status).toBe(200);

    // 20 a day, also when the quarter of an hour starts again.
    const nextQuarter = () =>
      db.rateLimit.deleteMany({ where: { key: { startsWith: "company-lookup:ip:" } } });
    await nextQuarter();
    for (let i = 0; i < 10; i++) expect((await ask({ nip })).status).toBe(200);
    await nextQuarter();
    expect((await ask({ nip })).status).toBe(429);

    await db.rateLimit.updateMany({
      where: { key: `company-lookup:day:${warsawDayKey(new Date())}` },
      data: { count: 90 },
    });
    const calls = register.mock.calls.length;
    expect((await ask({ nip: "5260001246" }, { ip: "203.0.113.72" })).status).toBe(503);
    expect(register).toHaveBeenCalledTimes(calls);
  });
});
