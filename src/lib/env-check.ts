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
  if ((env.CRON_SECRET ?? "").length < 32) {
    problems.push("CRON_SECRET must be set to at least 32 characters");
  }
  if ((env.ENCRYPTION_KEY ?? "").length < 32) {
    problems.push("ENCRYPTION_KEY must be set to at least 32 characters");
  }
  return problems;
}
