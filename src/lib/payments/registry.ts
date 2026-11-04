import { areMockProvidersAllowed, readMockSecret } from "@/lib/integrations/mock-guard";
import { createMockPaymentProvider } from "@/lib/integrations/mock/payments";
import { getP24PaymentProvider } from "@/lib/integrations/p24";
import { p24ProviderId } from "@/lib/integrations/p24/config";
import type { PaymentProvider } from "@/lib/payments/types";
import { absoluteUrl } from "@/lib/seo/site";

type Env = Record<string, string | undefined>;

// The provider for bank transfers, which the shop handles itself.
export const manualPaymentProviderId = "manual";

export const mockPaymentSimulationPath = "/dev/platnosc";

const mockBlikConfirmDelayMs = 2_000;

export function configuredPaymentProviderId(env: Env = process.env): string {
  return env.PAYMENT_PROVIDER || "mock";
}

// Webhooks name their provider in the URL, so the route asks for that one, not the configured
// one. An unknown or disallowed id returns null and the route answers 404.
export function getPaymentProviderById(id: string, env: Env = process.env): PaymentProvider | null {
  switch (id) {
    case "mock":
      if (!areMockProvidersAllowed(env)) {
        return null;
      }
      return createMockPaymentProvider({
        secret: readMockSecret(env),
        simulationUrl: absoluteUrl(mockPaymentSimulationPath),
        blikConfirmDelayMs: env.NODE_ENV === "test" ? null : mockBlikConfirmDelayMs,
      });
    case p24ProviderId:
      return getP24PaymentProvider(env);
    default:
      return null;
  }
}

export function getPaymentProvider(env: Env = process.env): PaymentProvider {
  const id = configuredPaymentProviderId(env);
  const provider = getPaymentProviderById(id, env);
  if (!provider) {
    throw new Error(`Payment provider "${id}" is unknown or not allowed in this environment`);
  }
  return provider;
}
