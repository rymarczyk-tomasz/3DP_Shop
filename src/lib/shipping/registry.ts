import { createFurgonetkaShippingProviderFromEnv } from "@/lib/integrations/furgonetka";
import { readFurgonetkaMapConfig } from "@/lib/integrations/furgonetka/map";
import { areMockProvidersAllowed, readMockSecret } from "@/lib/integrations/mock-guard";
import { createMockShippingProvider } from "@/lib/integrations/mock/shipping";
import type { ShippingProvider } from "@/lib/shipping/types";

type Env = Record<string, string | undefined>;

export function configuredShippingProviderId(env: Env = process.env): string {
  return env.SHIPPING_PROVIDER || "mock";
}

// Whether the checkout may load the map of points, which the Content-Security-Policy has to allow.
export function offersPickupMap(env: Env = process.env): boolean {
  if (configuredShippingProviderId(env) === "furgonetka")
    return readFurgonetkaMapConfig(env) !== null;
  return areMockProvidersAllowed(env) && env.E2E_MOCK_PICKUP_MAP === "1";
}

export function getShippingProviderById(
  id: string,
  env: Env = process.env,
): ShippingProvider | null {
  switch (id) {
    case "mock":
      return areMockProvidersAllowed(env)
        ? createMockShippingProvider({
            secret: readMockSecret(env),
            pickupMap: env.E2E_MOCK_PICKUP_MAP === "1",
          })
        : null;
    case "furgonetka":
      return createFurgonetkaShippingProviderFromEnv(env);
    default:
      return null;
  }
}

export function getShippingProvider(env: Env = process.env): ShippingProvider {
  const id = configuredShippingProviderId(env);
  const provider = getShippingProviderById(id, env);
  if (!provider) {
    throw new Error(`Shipping provider "${id}" is unknown or not allowed in this environment`);
  }
  return provider;
}
