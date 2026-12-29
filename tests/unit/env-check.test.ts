import { describe, expect, it } from "vitest";
import { findDevelopmentConfigWarnings, findProductionConfigProblems } from "@/lib/env-check";
import { areMockProvidersAllowed } from "@/lib/integrations/mock-guard";
import { getPaymentProviderById } from "@/lib/payments/registry";
import { getShippingProviderById } from "@/lib/shipping/registry";

const secrets = {
  CRON_SECRET: "c".repeat(32),
  ENCRYPTION_KEY: "e".repeat(32),
  IDENTITY_HMAC_KEY: "i".repeat(32),
  MOCK_PAYMENT_SECRET: "m".repeat(16),
};
const p24 = {
  P24_MERCHANT_ID: "100000",
  P24_POS_ID: "100000",
  P24_CRC: "crc",
  P24_API_KEY: "key",
};
// E-mail and file storage: what every production server needs.
const email = {
  UPLOADS_DIR: "/data/uploads",
  SMTP_HOST: "smtp.example.com",
  MAIL_FROM: "3DP <sklep@example.com>",
  ADMIN_NOTIFY_EMAIL: "admin@example.com",
};

// What a server has besides, on staging and in production (src/lib/deployment-check.ts).
const server = {
  APP_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://sklep.example.com",
  BETTER_AUTH_URL: "https://sklep.example.com",
  BETTER_AUTH_SECRET: "b".repeat(32),
  P24_SANDBOX: "false",
  FURGONETKA_SANDBOX: "false",
};

describe("findProductionConfigProblems", () => {
  it("refuses a production server on the mock providers", () => {
    const problems = findProductionConfigProblems({
      NODE_ENV: "production",
      ...server,
      ...secrets,
      ...email,
    });
    expect(problems).toEqual([
      "PAYMENT_PROVIDER must name a real operator in production",
      "SHIPPING_PROVIDER must name a real broker in production",
    ]);
  });

  it("refuses a short key of the closed shop, which somebody could guess", () => {
    const problems = (SHOP_CLOSED_KEY: string) =>
      findProductionConfigProblems({ NODE_ENV: "production", SHOP_CLOSED_KEY }).filter((problem) =>
        problem.startsWith("SHOP_CLOSED_KEY"),
      );
    expect(problems("zamkniete")).toHaveLength(1);
    expect(problems("x".repeat(32))).toEqual([]);
    expect(problems("")).toEqual([]);
  });

  it("refuses a production server without strong secrets", () => {
    const problems = findProductionConfigProblems({
      NODE_ENV: "production",
      ...server,
      PAYMENT_PROVIDER: "p24",
      ...p24,
      SHIPPING_PROVIDER: "furgonetka",
      FURGONETKA_CLIENT_ID: "id",
      FURGONETKA_CLIENT_SECRET: "secret",
      CRON_SECRET: "short",
      ...email,
    });
    expect(problems).toEqual([
      "CRON_SECRET must be set to at least 32 characters",
      "ENCRYPTION_KEY must be set to at least 32 characters",
      "IDENTITY_HMAC_KEY must be set to at least 32 characters",
    ]);
  });

  it("runs without invoices, but not with half of their settings", () => {
    const problemsWith = (env: Record<string, string>) =>
      findProductionConfigProblems({
        NODE_ENV: "production",
        ...server,
        ...secrets,
        ...email,
        ...env,
      }).filter((problem) => /INVOICE|FAKTUROWNIA/.test(problem));
    const account = { FAKTUROWNIA_DOMAIN: "sklep", FAKTUROWNIA_API_TOKEN: "very-secret" };
    const fakturownia = { INVOICE_PROVIDER: "fakturownia", ...account };
    expect(problemsWith({})).toEqual([]);
    expect(problemsWith({ ...fakturownia, FAKTUROWNIA_KSEF: "true" })).toEqual([]);
    expect(problemsWith({ INVOICE_PROVIDER: "fakturownia" })).toEqual([
      "FAKTUROWNIA_DOMAIN must be set for INVOICE_PROVIDER=fakturownia",
      "FAKTUROWNIA_API_TOKEN must be set for INVOICE_PROVIDER=fakturownia",
    ]);
    expect(problemsWith({ ...fakturownia, FAKTUROWNIA_DOMAIN: "https://sklep.pl" })).toEqual([
      "FAKTUROWNIA_DOMAIN must be the name of an account at fakturownia.pl",
    ]);
    expect(problemsWith({ ...fakturownia, FAKTUROWNIA_KSEF: "tak" })).toEqual([
      "FAKTUROWNIA_KSEF must be true, false or demo",
    ]);
    expect(problemsWith({ INVOICE_PROVIDER: "fakturowna" })).toHaveLength(1);
  });

  it("refuses an identity key equal to the encryption key", () => {
    const problems = findProductionConfigProblems({
      NODE_ENV: "production",
      ...server,
      PAYMENT_PROVIDER: "p24",
      ...p24,
      SHIPPING_PROVIDER: "furgonetka",
      FURGONETKA_CLIENT_ID: "id",
      FURGONETKA_CLIENT_SECRET: "secret",
      ...secrets,
      IDENTITY_HMAC_KEY: secrets.ENCRYPTION_KEY,
      ...email,
    });
    expect(problems).toEqual(["IDENTITY_HMAC_KEY must differ from ENCRYPTION_KEY"]);
  });

  it("refuses Furgonetka without the application keys", () => {
    const problems = findProductionConfigProblems({
      NODE_ENV: "production",
      ...server,
      PAYMENT_PROVIDER: "p24",
      ...p24,
      SHIPPING_PROVIDER: "furgonetka",
      ...secrets,
      ...email,
    });
    expect(problems).toEqual([
      "FURGONETKA_CLIENT_ID must be set for SHIPPING_PROVIDER=furgonetka",
      "FURGONETKA_CLIENT_SECRET must be set for SHIPPING_PROVIDER=furgonetka",
    ]);
  });

  it("lets local Playwright runs test a production build on the mocks", () => {
    expect(
      findProductionConfigProblems({
        NODE_ENV: "production",
        E2E_MOCK_PROVIDERS: "1",
        ...secrets,
        ...email,
      }),
    ).toEqual([]);
  });

  it("refuses uploads in a folder that disappears with the container", () => {
    const env = { NODE_ENV: "production", E2E_MOCK_PROVIDERS: "1", ...secrets, ...email };
    const message = "UPLOADS_DIR must be an absolute path to a volume for STORAGE_DRIVER=local";
    expect(findProductionConfigProblems({ ...env, UPLOADS_DIR: "./uploads" })).toEqual([message]);
    expect(findProductionConfigProblems({ ...env, UPLOADS_DIR: undefined })).toEqual([message]);
    expect(findProductionConfigProblems({ ...env, STORAGE_DRIVER: "ftp" })).toEqual([
      "STORAGE_DRIVER must be local or s3",
    ]);
  });

  it("refuses S3 storage without its settings or without HTTPS", () => {
    const env = {
      NODE_ENV: "production",
      E2E_MOCK_PROVIDERS: "1",
      ...secrets,
      ...email,
      STORAGE_DRIVER: "s3",
    };
    expect(findProductionConfigProblems(env)).toEqual(
      ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY", "S3_SECRET_KEY"].map(
        (name) => `${name} must be set for STORAGE_DRIVER=s3`,
      ),
    );
    const complete = { ...env, S3_BUCKET: "b", S3_ACCESS_KEY: "a", S3_SECRET_KEY: "s" };
    expect(
      findProductionConfigProblems({ ...complete, S3_ENDPOINT: "http://s3.example.com" }),
    ).toEqual(["S3_ENDPOINT must be an https:// address"]);
    expect(
      findProductionConfigProblems({ ...complete, S3_ENDPOINT: "https://s3.example.com" }),
    ).toEqual([]);
  });

  it("checks nothing outside production", () => {
    expect(findProductionConfigProblems({ NODE_ENV: "development" })).toEqual([]);
  });

  it("refuses a production server that cannot send order e-mails or admin alerts", () => {
    const problems = findProductionConfigProblems({
      NODE_ENV: "production",
      E2E_MOCK_PROVIDERS: "1",
      ...secrets,
      ...email,
      ADMIN_NOTIFY_EMAIL: "  ",
      MAIL_FROM: undefined,
    });
    expect(problems).toEqual([
      "MAIL_FROM must be set in production",
      "ADMIN_NOTIFY_EMAIL must be set in production",
    ]);
  });
});

describe("findDevelopmentConfigWarnings", () => {
  it("warns about an empty admin alert recipient", () => {
    expect(
      findDevelopmentConfigWarnings({ NODE_ENV: "development", ...email, ADMIN_NOTIFY_EMAIL: "" }),
    ).toEqual([
      "ADMIN_NOTIFY_EMAIL is empty: order e-mails that need it will fail until it is set",
    ]);
    expect(findDevelopmentConfigWarnings({ NODE_ENV: "development", ...email })).toEqual([]);
  });
});

describe("provider registries", () => {
  it("hide the mocks from a production server", () => {
    const env = { NODE_ENV: "production", ...secrets };
    expect(areMockProvidersAllowed(env)).toBe(false);
    expect(getPaymentProviderById("mock", env)).toBeNull();
    expect(getShippingProviderById("mock", env)).toBeNull();
  });

  it("offer the mocks in development", () => {
    const env = { NODE_ENV: "development", ...secrets };
    expect(getPaymentProviderById("mock", env)?.id).toBe("mock");
    expect(getShippingProviderById("mock", env)?.id).toBe("mock");
  });

  it("know no other operator yet", () => {
    expect(getPaymentProviderById("p24", { NODE_ENV: "development", ...secrets })).toBeNull();
    expect(getPaymentProviderById("constructor", { NODE_ENV: "development" })).toBeNull();
  });
});
