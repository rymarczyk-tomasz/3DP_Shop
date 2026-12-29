import { readAppEnv, type AppEnv } from "@/lib/app-env";
import { fakturowniaProviderId, readKsefMode } from "@/lib/integrations/fakturownia/config";
import { configuredInvoiceProviderId } from "@/lib/invoices/registry";

type Env = Record<string, string | undefined>;

// Switches of the Playwright runs. On a server they would open the mock payments and /dev.
const testSwitches = ["E2E_DEV_UI", "E2E_MOCK_PROVIDERS", "E2E_MOCK_PICKUP_MAP"] as const;

const secretNames = [
  "ENCRYPTION_KEY",
  "IDENTITY_HMAC_KEY",
  "CRON_SECRET",
  "BETTER_AUTH_SECRET",
] as const;

// What must hold on a server and differs between staging and production (docs/DEPLOYMENT.md).
// Messages for src/lib/env-check.ts, without values.
export function findDeploymentProblems(env: Env): string[] {
  const appEnv = readAppEnv(env);
  if (!appEnv) {
    // A local Playwright run tests a production build and is no server.
    const isLocalTestRun = env.E2E_MOCK_PROVIDERS === "1" && !env.APP_ENV?.trim();
    return isLocalTestRun ? [] : ["APP_ENV must be staging or production"];
  }
  return [
    ...testSwitches
      .filter((name) => env[name]?.trim())
      .map((name) => `${name} is for local tests and must not be set on a server`),
    ...findSandboxProblems(appEnv, env),
    ...findAddressProblems(env),
    ...findSecretProblems(env),
  ];
}

// Staging never touches real money, parcels or tax documents, and production never pretends to.
function findSandboxProblems(appEnv: AppEnv, env: Env): string[] {
  const problems: string[] = [];
  for (const name of ["P24_SANDBOX", "FURGONETKA_SANDBOX"] as const) {
    // The integrations leave the sandbox only for the exact value "false".
    const isReal = env[name] === "false";
    if (appEnv === "production" && !isReal) problems.push(`${name} must be false in production`);
    if (appEnv === "staging" && isReal) problems.push(`${name} must not be false on staging`);
  }
  if (configuredInvoiceProviderId(env) === fakturowniaProviderId) {
    const ksef = readKsefMode(env);
    if (appEnv === "production" && ksef === "demo") {
      problems.push("FAKTUROWNIA_KSEF must not be demo in production");
    }
    if (appEnv === "staging" && ksef === "production") {
      problems.push("FAKTUROWNIA_KSEF must not be true on staging");
    }
  }
  // The mailbox of docker-compose.prod.yml that catches everything (profile "mailpit").
  if (appEnv === "production" && env.SMTP_HOST?.trim() === "mailpit") {
    problems.push("SMTP_HOST must be a real mail server in production");
  }
  return problems;
}

function findAddressProblems(env: Env): string[] {
  const problems: string[] = [];
  const site = env.NEXT_PUBLIC_SITE_URL?.trim() ?? "";
  const url = URL.parse(site);
  if (url?.protocol !== "https:" || url.origin !== site.replace(/\/$/, "")) {
    problems.push("NEXT_PUBLIC_SITE_URL must be the https:// address of the shop, without a path");
  } else if (URL.parse(env.BETTER_AUTH_URL ?? "")?.origin !== url.origin) {
    problems.push("BETTER_AUTH_URL must be the same address as NEXT_PUBLIC_SITE_URL");
  }
  if (env.PAYMENT_NOTIFY_BASE_URL?.trim()) {
    problems.push("PAYMENT_NOTIFY_BASE_URL is for local tests and must not be set on a server");
  }
  return problems;
}

function findSecretProblems(env: Env): string[] {
  const problems = secretNames
    // The examples are long enough to pass a check of the length.
    .filter((name) => /^(wygeneruj|zmien)/i.test(env[name]?.trim() ?? ""))
    .map((name) => `${name} still has the value from an example file`);
  if ((env.BETTER_AUTH_SECRET ?? "").length < 32) {
    problems.push("BETTER_AUTH_SECRET must be set to at least 32 characters");
  }
  return problems;
}
