type Env = Record<string, string | undefined>;

export const furgonetkaProviderId = "furgonetka";

export const furgonetkaCallbackPath = "/api/integrations/furgonetka/callback";

export type FurgonetkaConfig = {
  sandbox: boolean;
  clientId: string;
  clientSecret: string;
  // REST API and OAuth endpoints share this host.
  apiBaseUrl: string;
  redirectUri: string;
};

// Sandbox unless FURGONETKA_SANDBOX is explicitly "false", so a missing setting never reaches
// the production account. Returns null when the application keys are missing.
export function readFurgonetkaConfig(env: Env = process.env): FurgonetkaConfig | null {
  const clientId = env.FURGONETKA_CLIENT_ID?.trim();
  const clientSecret = env.FURGONETKA_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }
  const sandbox = env.FURGONETKA_SANDBOX !== "false";
  const siteUrl = (env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return {
    sandbox,
    clientId,
    clientSecret,
    apiBaseUrl: sandbox ? "https://api.sandbox.furgonetka.pl" : "https://api.furgonetka.pl",
    redirectUri: `${siteUrl}${furgonetkaCallbackPath}`,
  };
}

export function requireFurgonetkaConfig(env: Env = process.env): FurgonetkaConfig {
  const config = readFurgonetkaConfig(env);
  if (!config) {
    throw new Error("FURGONETKA_CLIENT_ID and FURGONETKA_CLIENT_SECRET must be set");
  }
  return config;
}
