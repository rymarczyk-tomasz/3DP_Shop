import { describe, expect, it } from "vitest";
import { findProductionConfigProblems } from "@/lib/env-check";
import { areMockProvidersAllowed } from "@/lib/integrations/mock-guard";
import { getPaymentProviderById } from "@/lib/payments/registry";
import { getShippingProviderById } from "@/lib/shipping/registry";

const secrets = {
  CRON_SECRET: "c".repeat(32),
  ENCRYPTION_KEY: "e".repeat(32),
  MOCK_PAYMENT_SECRET: "m".repeat(16),
};

describe("findProductionConfigProblems", () => {
  it("refuses a production server on the mock providers", () => {
    const problems = findProductionConfigProblems({ NODE_ENV: "production", ...secrets });
    expect(problems).toEqual([
      "PAYMENT_PROVIDER must name a real operator in production",
      "SHIPPING_PROVIDER must name a real broker in production",
    ]);
  });

  it("refuses a production server without strong secrets", () => {
    const problems = findProductionConfigProblems({
      NODE_ENV: "production",
      PAYMENT_PROVIDER: "p24",
      SHIPPING_PROVIDER: "furgonetka",
      CRON_SECRET: "short",
    });
    expect(problems).toEqual([
      "CRON_SECRET must be set to at least 32 characters",
      "ENCRYPTION_KEY must be set to at least 32 characters",
    ]);
  });

  it("lets local Playwright runs test a production build on the mocks", () => {
    expect(
      findProductionConfigProblems({ NODE_ENV: "production", E2E_MOCK_PROVIDERS: "1", ...secrets }),
    ).toEqual([]);
  });

  it("checks nothing outside production", () => {
    expect(findProductionConfigProblems({ NODE_ENV: "development" })).toEqual([]);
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
