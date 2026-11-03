import { areMockProvidersAllowed } from "@/lib/integrations/mock-guard";
import { configuredPaymentProviderId } from "@/lib/payments/registry";
import { configuredShippingProviderId } from "@/lib/shipping/registry";

type Env = Record<string, string | undefined>;

// Problems that must stop a production server from starting. Returns messages without values.
export function findProductionConfigProblems(env: Env = process.env): string[] {
  if (env.NODE_ENV !== "production") {
    return [];
  }
  const problems: string[] = [];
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
  if ((env.CRON_SECRET ?? "").length < 32) {
    problems.push("CRON_SECRET must be set to at least 32 characters");
  }
  if ((env.ENCRYPTION_KEY ?? "").length < 32) {
    problems.push("ENCRYPTION_KEY must be set to at least 32 characters");
  }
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
