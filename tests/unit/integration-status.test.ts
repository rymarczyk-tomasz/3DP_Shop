import { afterEach, describe, expect, it, vi } from "vitest";
import { mailer } from "@/lib/email/mailer";
import { testConnection } from "@/lib/integrations/connection-test";
import { listIntegrations } from "@/lib/integrations/status";
import type { TokenStatus } from "@/lib/integrations/token-store";
import { p24Fixture } from "./helpers/p24-fake";

const now = new Date("2026-12-28T12:00:00Z");
const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000);
const connected: TokenStatus = {
  accessExpiresAt: inDays(20),
  refreshExpiresAt: inDays(60),
  lastError: null,
};

const secrets = {
  P24_MERCHANT_ID: "987654",
  P24_POS_ID: "987655",
  P24_CRC: "very-secret-crc",
  P24_API_KEY: "very-secret-api-key",
  FURGONETKA_CLIENT_ID: "very-secret-client-id",
  FURGONETKA_CLIENT_SECRET: "very-secret-client-secret",
  SMTP_HOST: "smtp.very-secret.example.com",
  SMTP_USER: "very-secret-user",
  SMTP_PASSWORD: "very-secret-password",
  MAIL_FROM: "very-secret@example.com",
  FAKTUROWNIA_DOMAIN: "very-secret-account",
  FAKTUROWNIA_API_TOKEN: "very-secret-token",
};

const list = (env: Record<string, string>, tokens: TokenStatus | null = connected) =>
  listIntegrations(env, async () => tokens, now);

async function one(id: string, ...input: Parameters<typeof list>) {
  return (await list(...input)).find((integration) => integration.id === id);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("listIntegrations", () => {
  it("never gives away a value, not even a part of one", async () => {
    const answer = JSON.stringify(await list(secrets));
    for (const value of Object.values(secrets)) expect(answer).not.toContain(value);
    expect(answer).not.toContain("secret");
  });

  it("names what is missing", async () => {
    expect(await one("p24", { P24_CRC: "x" })).toMatchObject({
      state: "missing",
      mode: null,
      missing: ["P24_MERCHANT_ID", "P24_POS_ID", "P24_API_KEY"],
      mocked: true,
    });
    expect(await one("furgonetka", {})).toMatchObject({
      state: "missing",
      missing: ["FURGONETKA_CLIENT_ID", "FURGONETKA_CLIENT_SECRET"],
    });
    expect(await one("smtp", { SMTP_HOST: "mail" })).toMatchObject({
      state: "missing",
      missing: ["MAIL_FROM"],
    });
    expect(await one("p24", { ...secrets, P24_POS_ID: "not a number" })).toMatchObject({
      state: "missing",
      missing: ["P24_MERCHANT_ID", "P24_POS_ID"],
    });
  });

  it("tells the sandbox from production", async () => {
    expect(await one("p24", secrets)).toMatchObject({ state: "ready", mode: "sandbox" });
    expect(await one("p24", { ...secrets, P24_SANDBOX: "false" })).toMatchObject({
      mode: "production",
    });
    expect(await one("p24", { ...secrets, PAYMENT_PROVIDER: "p24" })).toMatchObject({
      mocked: false,
    });
  });

  it("says whether the Furgonetka account is connected", async () => {
    expect(await one("furgonetka", secrets)).toMatchObject({ state: "ready" });
    expect(await one("furgonetka", secrets, null)).toMatchObject({ state: "not_connected" });
    expect(
      await one("furgonetka", secrets, { ...connected, lastError: "invalid_grant" }),
    ).toMatchObject({ state: "reconnect" });
    expect(await one("furgonetka", secrets, { ...connected, refreshExpiresAt: now })).toMatchObject(
      { state: "reconnect" },
    );
  });
});

describe("the state of Fakturownia", () => {
  it("asks for the keys, and on a real server for the switch as well", async () => {
    expect(await one("fakturownia", {})).toMatchObject({
      state: "missing",
      missing: ["FAKTUROWNIA_DOMAIN", "FAKTUROWNIA_API_TOKEN"],
      mocked: true,
    });
    const production = { ...secrets, NODE_ENV: "production" };
    expect(await one("fakturownia", production)).toMatchObject({
      state: "missing",
      missing: ["INVOICE_PROVIDER"],
      mocked: false,
    });
    const chosen = { ...production, INVOICE_PROVIDER: "fakturownia" };
    expect(await one("fakturownia", chosen)).toMatchObject({ state: "ready", mocked: false });
    expect(await one("fakturownia", { ...chosen, FAKTUROWNIA_DOMAIN: "a/b" })).toMatchObject({
      state: "missing",
      missing: ["FAKTUROWNIA_DOMAIN"],
    });
  });
});

describe("testConnection", () => {
  function setKeys() {
    for (const [name, value] of Object.entries(secrets)) vi.stubEnv(name, value);
  }

  it("asks nobody without keys", async () => {
    const fetchFn = vi.fn();
    vi.stubGlobal("fetch", fetchFn);
    const verify = vi.spyOn(mailer, "verify");
    vi.stubEnv("SMTP_HOST", "");
    for (const integration of ["p24", "furgonetka", "smtp", "fakturownia"] as const) {
      expect(await testConnection(integration)).toEqual({ outcome: "not_configured" });
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  it("only reads at Przelewy24 and starts no payment", async () => {
    setKeys();
    const fetchFn = vi.fn<typeof fetch>(async () => Response.json(p24Fixture("test-access")));
    vi.stubGlobal("fetch", fetchFn);
    expect(await testConnection("p24")).toEqual({ outcome: "ok" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(String(url)).toBe("https://sandbox.przelewy24.pl/api/v1/testAccess");
    expect(init?.method).toBe("GET");
  });

  it("reads only the companies of the Fakturownia account", async () => {
    setKeys();
    const fetchFn = vi.fn<typeof fetch>(async () => Response.json([{ id: 1 }]));
    vi.stubGlobal("fetch", fetchFn);
    expect(await testConnection("fakturownia")).toEqual({ outcome: "ok" });
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(String(url)).toBe("https://very-secret-account.fakturownia.pl/departments.json");
    expect(init?.method).toBe("GET");
    fetchFn.mockResolvedValue(Response.json({}, { status: 401 }));
    expect(await testConnection("fakturownia")).toEqual({ outcome: "wrong_keys" });
    fetchFn.mockResolvedValue(new Response("<html>"));
    expect(await testConnection("fakturownia")).toEqual({ outcome: "no_answer" });
  });

  it.each([
    [
      "wrong keys",
      async () => Response.json({ error: "Incorrect", code: 401 }, { status: 401 }),
      "wrong_keys",
    ],
    ["a broken operator", async () => new Response("oops", { status: 503 }), "no_answer"],
    [
      "no network",
      async () => {
        throw new TypeError("fetch failed");
      },
      "no_answer",
    ],
  ])("says only a word about %s", async (_, answer, outcome) => {
    setKeys();
    vi.stubGlobal("fetch", answer);
    expect(await testConnection("p24")).toEqual({ outcome });
  });

  it("greets the mail server without sending anything", async () => {
    setKeys();
    const send = vi.spyOn(mailer, "send");
    const verify = vi.spyOn(mailer, "verify").mockResolvedValue(undefined);
    expect(await testConnection("smtp")).toEqual({ outcome: "ok" });
    verify.mockRejectedValue(Object.assign(new Error("535 very-secret-user"), { code: "EAUTH" }));
    expect(await testConnection("smtp")).toEqual({ outcome: "wrong_keys" });
    verify.mockRejectedValue(new Error("connect ECONNREFUSED smtp.very-secret.example.com"));
    expect(await testConnection("smtp")).toEqual({ outcome: "no_answer" });
    expect(send).not.toHaveBeenCalled();
  });
});
