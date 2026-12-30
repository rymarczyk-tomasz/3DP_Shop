import { findAnalyticsProblems } from "@/lib/analytics/config";
import { findDeploymentProblems } from "@/lib/deployment-check";
import {
  fakturowniaProviderId,
  missingFakturowniaVariables,
  readFakturowniaConfig,
  readKsefMode,
} from "@/lib/integrations/fakturownia/config";
import { areMockProvidersAllowed } from "@/lib/integrations/mock-guard";
import { mockInvoiceProviderId } from "@/lib/integrations/mock/invoices";
import { missingP24Variables, p24ProviderId, readP24Config } from "@/lib/integrations/p24/config";
import { configuredInvoiceProviderId } from "@/lib/invoices/registry";
import { configuredPaymentProviderId } from "@/lib/payments/registry";
import { configuredShippingProviderId } from "@/lib/shipping/registry";
import { minClosedKeyLength, readClosedKey } from "@/lib/shop-closed";
import { findStorageProblems } from "@/lib/storage";

type Env = Record<string, string | undefined>;

// Problems that must stop a production server from starting. Returns messages without values.
export function findProductionConfigProblems(env: Env = process.env): string[] {
  if (env.NODE_ENV !== "production") {
    return [];
  }
  const problems = findDeploymentProblems(env);
  const mockAllowed = areMockProvidersAllowed(env);
  if (configuredPaymentProviderId(env) === "mock" && !mockAllowed) {
    problems.push("PAYMENT_PROVIDER must name a real operator in production");
  }
  if (configuredShippingProviderId(env) === "mock" && !mockAllowed) {
    problems.push("SHIPPING_PROVIDER must name a real broker in production");
  }
  if (configuredShippingProviderId(env) === "furgonetka") {
    for (const name of ["FURGONETKA_CLIENT_ID", "FURGONETKA_CLIENT_SECRET"] as const) {
      if (!env[name]?.trim()) problems.push(`${name} must be set for SHIPPING_PROVIDER=furgonetka`);
    }
  }
  if (configuredPaymentProviderId(env) === p24ProviderId) {
    const missing = missingP24Variables(env);
    for (const name of missing) {
      problems.push(`${name} must be set for PAYMENT_PROVIDER=p24`);
    }
    if (missing.length === 0 && !readP24Config(env)) {
      problems.push("P24_MERCHANT_ID and P24_POS_ID must be positive numbers");
    }
  }
  // Invoices are optional, so an empty INVOICE_PROVIDER is fine; a half of the settings is not.
  const invoiceProvider = configuredInvoiceProviderId(env);
  if (invoiceProvider === fakturowniaProviderId) {
    const missing = missingFakturowniaVariables(env);
    for (const name of missing) {
      problems.push(`${name} must be set for INVOICE_PROVIDER=fakturownia`);
    }
    if (missing.length === 0 && !readFakturowniaConfig(env)) {
      problems.push("FAKTUROWNIA_DOMAIN must be the name of an account at fakturownia.pl");
    }
    if (!readKsefMode(env)) {
      problems.push("FAKTUROWNIA_KSEF must be true, false or demo");
    }
  } else if (invoiceProvider !== mockInvoiceProviderId) {
    problems.push("INVOICE_PROVIDER must be fakturownia or empty in production");
  }
  if ((env.CRON_SECRET ?? "").length < 32) {
    problems.push("CRON_SECRET must be set to at least 32 characters");
  }
  if ((env.ENCRYPTION_KEY ?? "").length < 32) {
    problems.push("ENCRYPTION_KEY must be set to at least 32 characters");
  }
  if ((env.IDENTITY_HMAC_KEY ?? "").length < 32) {
    problems.push("IDENTITY_HMAC_KEY must be set to at least 32 characters");
  } else if (env.IDENTITY_HMAC_KEY === env.ENCRYPTION_KEY) {
    problems.push("IDENTITY_HMAC_KEY must differ from ENCRYPTION_KEY");
  }
  const closedKey = readClosedKey(env);
  if (closedKey && closedKey.length < minClosedKeyLength) {
    problems.push(
      `SHOP_CLOSED_KEY must have at least ${minClosedKeyLength} characters, or be empty in an open shop`,
    );
  }
  problems.push(...findAnalyticsProblems(env));
  problems.push(...findStorageProblems(env));
  problems.push(...missingEmailSettings(env).map((name) => `${name} must be set in production`));
  return problems;
}

// Order e-mails fail without these; admin alerts in particular need a recipient.
const emailSettings = ["SMTP_HOST", "MAIL_FROM", "ADMIN_NOTIFY_EMAIL"] as const;

function missingEmailSettings(env: Env): string[] {
  return emailSettings.filter((name) => !env[name]?.trim());
}

// Outside production a missing setting only warns: the e-mail waits in Notification as FAILED
// until the setting is fixed and `npm run cron -- retry-post-payment` runs.
export function findDevelopmentConfigWarnings(env: Env = process.env): string[] {
  if (env.NODE_ENV === "production") {
    return [];
  }
  return missingEmailSettings(env).map(
    (name) => `${name} is empty: order e-mails that need it will fail until it is set`,
  );
}
