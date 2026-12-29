import { describe, expect, it } from "vitest";
import { readAppEnv } from "@/lib/app-env";
import { findDeploymentProblems } from "@/lib/deployment-check";
import { findProductionConfigProblems } from "@/lib/env-check";

const common = {
  NEXT_PUBLIC_SITE_URL: "https://sklep.example.com",
  BETTER_AUTH_URL: "https://sklep.example.com",
  BETTER_AUTH_SECRET: "b".repeat(32),
  ENCRYPTION_KEY: "e".repeat(32),
  IDENTITY_HMAC_KEY: "i".repeat(32),
  CRON_SECRET: "c".repeat(32),
  SMTP_HOST: "smtp.example.com",
};
const staging = { ...common, APP_ENV: "staging" };
const production = {
  ...common,
  APP_ENV: "production",
  P24_SANDBOX: "false",
  FURGONETKA_SANDBOX: "false",
};

describe("readAppEnv", () => {
  it("knows the two servers and nothing else", () => {
    expect(readAppEnv({ APP_ENV: "staging" })).toBe("staging");
    expect(readAppEnv({ APP_ENV: " production " })).toBe("production");
    for (const APP_ENV of [undefined, "", "Production", "prod", "development"]) {
      expect(readAppEnv({ APP_ENV })).toBeNull();
    }
  });
});

describe("findDeploymentProblems", () => {
  it("accepts a complete staging and a complete production", () => {
    expect(findDeploymentProblems(staging)).toEqual([]);
    expect(findDeploymentProblems(production)).toEqual([]);
  });

  it("refuses a server that does not say which one it is", () => {
    const message = "APP_ENV must be staging or production";
    expect(findDeploymentProblems({ ...common, APP_ENV: undefined })).toEqual([message]);
    expect(findDeploymentProblems({ ...common, APP_ENV: "prod" })).toEqual([message]);
    // The switch of the local test runs is no way around a wrong value.
    expect(findDeploymentProblems({ ...common, APP_ENV: "prod", E2E_MOCK_PROVIDERS: "1" })).toEqual(
      [message],
    );
  });

  it("leaves a local Playwright run alone", () => {
    expect(findDeploymentProblems({ E2E_MOCK_PROVIDERS: "1" })).toEqual([]);
  });

  it("refuses the switches of the tests on both servers", () => {
    for (const env of [staging, production]) {
      expect(
        findDeploymentProblems({
          ...env,
          E2E_DEV_UI: "1",
          E2E_MOCK_PROVIDERS: "1",
          E2E_MOCK_PICKUP_MAP: "1",
        }),
      ).toHaveLength(3);
    }
  });

  it("refuses production on a sandbox, also when the setting is missing or misspelled", () => {
    for (const value of ["true", "", undefined, "False", "0"]) {
      expect(
        findDeploymentProblems({ ...production, P24_SANDBOX: value, FURGONETKA_SANDBOX: value }),
      ).toEqual([
        "P24_SANDBOX must be false in production",
        "FURGONETKA_SANDBOX must be false in production",
      ]);
    }
  });

  it("refuses staging with real payments or parcels", () => {
    expect(
      findDeploymentProblems({ ...staging, P24_SANDBOX: "false", FURGONETKA_SANDBOX: "false" }),
    ).toEqual([
      "P24_SANDBOX must not be false on staging",
      "FURGONETKA_SANDBOX must not be false on staging",
    ]);
    expect(findDeploymentProblems({ ...staging, P24_SANDBOX: "true" })).toEqual([]);
  });

  it("keeps real KSeF documents to production and trial ones to staging", () => {
    const invoices = (env: object, ksef: string) =>
      findDeploymentProblems({ ...env, INVOICE_PROVIDER: "fakturownia", FAKTUROWNIA_KSEF: ksef });
    expect(invoices(staging, "true")).toEqual(["FAKTUROWNIA_KSEF must not be true on staging"]);
    expect(invoices(staging, "demo")).toEqual([]);
    expect(invoices(production, "demo")).toEqual([
      "FAKTUROWNIA_KSEF must not be demo in production",
    ]);
    expect(invoices(production, "true")).toEqual([]);
  });

  it("keeps the mailbox that catches everything out of production", () => {
    expect(findDeploymentProblems({ ...staging, SMTP_HOST: "mailpit" })).toEqual([]);
    expect(findDeploymentProblems({ ...production, SMTP_HOST: "mailpit" })).toEqual([
      "SMTP_HOST must be a real mail server in production",
    ]);
  });

  it("wants one https:// address without a path", () => {
    const message = "NEXT_PUBLIC_SITE_URL must be the https:// address of the shop, without a path";
    for (const NEXT_PUBLIC_SITE_URL of [
      undefined,
      "http://sklep.example.com",
      "sklep.example.com",
      "https://sklep.example.com/sklep",
    ]) {
      expect(findDeploymentProblems({ ...staging, NEXT_PUBLIC_SITE_URL })).toEqual([message]);
    }
    expect(
      findDeploymentProblems({ ...staging, NEXT_PUBLIC_SITE_URL: "https://sklep.example.com/" }),
    ).toEqual([]);
    expect(
      findDeploymentProblems({ ...staging, BETTER_AUTH_URL: "https://inny.example.com" }),
    ).toEqual(["BETTER_AUTH_URL must be the same address as NEXT_PUBLIC_SITE_URL"]);
  });

  it("refuses a notification address left over from a test", () => {
    expect(
      findDeploymentProblems({ ...staging, PAYMENT_NOTIFY_BASE_URL: "https://tunnel.example" }),
    ).toEqual(["PAYMENT_NOTIFY_BASE_URL is for local tests and must not be set on a server"]);
  });

  it("refuses the secrets of .env.example, which anyone can read", () => {
    const example = "wygeneruj_openssl_rand_base64_32";
    expect(example.length).toBeGreaterThanOrEqual(32);
    expect(
      findDeploymentProblems({ ...staging, ENCRYPTION_KEY: example, BETTER_AUTH_SECRET: example }),
    ).toEqual([
      "ENCRYPTION_KEY still has the value from an example file",
      "BETTER_AUTH_SECRET still has the value from an example file",
    ]);
    expect(findDeploymentProblems({ ...staging, BETTER_AUTH_SECRET: "short" })).toEqual([
      "BETTER_AUTH_SECRET must be set to at least 32 characters",
    ]);
  });

  it("is part of the check that stops the server from starting", () => {
    expect(
      findProductionConfigProblems({ NODE_ENV: "production", ...staging, P24_SANDBOX: "false" }),
    ).toContain("P24_SANDBOX must not be false on staging");
  });
});
