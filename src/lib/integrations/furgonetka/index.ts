import { createFurgonetkaAuth, type FurgonetkaAuth } from "@/lib/integrations/furgonetka/auth";
import { furgonetkaProviderId, readFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import { createDbTokenStore, type TokenStore } from "@/lib/integrations/token-store";

type Env = Record<string, string | undefined>;

export function furgonetkaTokenStore(): TokenStore {
  return createDbTokenStore(furgonetkaProviderId);
}

// null when the application keys are not configured.
export function getFurgonetkaAuth(env: Env = process.env): FurgonetkaAuth | null {
  const config = readFurgonetkaConfig(env);
  return config ? createFurgonetkaAuth({ config, store: furgonetkaTokenStore() }) : null;
}
