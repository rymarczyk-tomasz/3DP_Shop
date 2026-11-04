import { createFurgonetkaAuth, type FurgonetkaAuth } from "@/lib/integrations/furgonetka/auth";
import { createFurgonetkaClient } from "@/lib/integrations/furgonetka/client";
import { furgonetkaProviderId, readFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import { readFurgonetkaMapConfig } from "@/lib/integrations/furgonetka/map";
import { createFurgonetkaShippingProvider } from "@/lib/integrations/furgonetka/shipping";
import { createDbTokenStore, type TokenStore } from "@/lib/integrations/token-store";
import { loadShippingSettings } from "@/lib/shipping/settings-store";
import type { ShippingProvider } from "@/lib/shipping/types";

type Env = Record<string, string | undefined>;

export function furgonetkaTokenStore(): TokenStore {
  return createDbTokenStore(furgonetkaProviderId);
}

// null when the application keys are not configured.
export function getFurgonetkaAuth(env: Env = process.env): FurgonetkaAuth | null {
  const config = readFurgonetkaConfig(env);
  return config ? createFurgonetkaAuth({ config, store: furgonetkaTokenStore() }) : null;
}

// null when the application keys are not configured.
export function createFurgonetkaShippingProviderFromEnv(
  env: Env = process.env,
): ShippingProvider | null {
  const config = readFurgonetkaConfig(env);
  if (!config) {
    return null;
  }
  const auth = createFurgonetkaAuth({ config, store: furgonetkaTokenStore() });
  return createFurgonetkaShippingProvider({
    client: createFurgonetkaClient({ config, auth }),
    loadSettings: loadShippingSettings,
    webhookToken: env.FURGONETKA_WEBHOOK_TOKEN?.trim() || undefined,
    mapConfig: readFurgonetkaMapConfig(env),
  });
}
