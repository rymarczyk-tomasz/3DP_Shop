// Shared by vitest.config.mts and vitest.integration.config.mts. Tests run on the mock
// providers and fakes only: whatever a developer's .env or shell says about the operators is
// replaced here, so no test picks up sandbox keys by accident.
export const operatorTestEnv: Record<string, string> = {
  PAYMENT_PROVIDER: "mock",
  SHIPPING_PROVIDER: "mock",
  PAYMENT_NOTIFY_BASE_URL: "",
  P24_SANDBOX: "true",
  P24_MERCHANT_ID: "",
  P24_POS_ID: "",
  P24_CRC: "",
  P24_API_KEY: "",
  FURGONETKA_SANDBOX: "true",
  FURGONETKA_CLIENT_ID: "",
  FURGONETKA_CLIENT_SECRET: "",
  FURGONETKA_WEBHOOK_TOKEN: "",
  NEXT_PUBLIC_FURGONETKA_MAP_KEY: "",
  INVOICE_PROVIDER: "mock",
  FAKTUROWNIA_DOMAIN: "",
  FAKTUROWNIA_API_TOKEN: "",
  FAKTUROWNIA_KSEF: "",
  COMPANY_LOOKUP_PROVIDER: "mock",
  GA4_MEASUREMENT_ID: "",
  PLAUSIBLE_DOMAIN: "",
  // A fake Google client: Google answers come from a stubbed fetch in the tests.
  GOOGLE_CLIENT_ID: "test-google-client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-google-client-secret",
};
