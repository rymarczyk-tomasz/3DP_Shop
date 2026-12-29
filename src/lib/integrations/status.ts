import { missingP24Variables, p24ProviderId, readP24Config } from "@/lib/integrations/p24/config";
import { furgonetkaTokenStore } from "@/lib/integrations/furgonetka";
import { furgonetkaProviderId, readFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import type { TokenStatus } from "@/lib/integrations/token-store";
import { configuredPaymentProviderId } from "@/lib/payments/registry";
import { configuredShippingProviderId } from "@/lib/shipping/registry";
import type { IntegrationState, IntegrationStatus } from "@/lib/types/admin-shipping";

type Env = Record<string, string | undefined>;

// What the panel shows about each integration. It reads .env, but gives away only the names of the
// variables that are missing, never a value or a part of one.

const missingIn = (env: Env, names: readonly string[]) =>
  names.filter((name) => !env[name]?.trim());

const modeOf = (config: { sandbox: boolean } | null) =>
  config && (config.sandbox ? "sandbox" : "production");

function connectionState(tokens: TokenStatus | null, now: Date): IntegrationState {
  if (!tokens) return "not_connected";
  return tokens.lastError || tokens.refreshExpiresAt <= now ? "reconnect" : "ready";
}

export async function listIntegrations(
  env: Env = process.env,
  readTokens: () => Promise<TokenStatus | null> = () => furgonetkaTokenStore().status(),
  now = new Date(),
): Promise<IntegrationStatus[]> {
  const p24 = readP24Config(env);
  const missingP24 = missingP24Variables(env);
  const furgonetka = readFurgonetkaConfig(env);
  const missingSmtp = missingIn(env, ["SMTP_HOST", "MAIL_FROM"]);
  const later = { state: "planned", mode: null, missing: [], mocked: false } as const;

  return [
    {
      id: "p24",
      state: p24 ? "ready" : "missing",
      mode: modeOf(p24),
      // All set but unusable: one of the numbers is not a number.
      missing: p24 || missingP24.length > 0 ? missingP24 : ["P24_MERCHANT_ID", "P24_POS_ID"],
      mocked: configuredPaymentProviderId(env) !== p24ProviderId,
    },
    {
      id: "furgonetka",
      state: furgonetka ? connectionState(await readTokens(), now) : "missing",
      mode: modeOf(furgonetka),
      missing: missingIn(env, ["FURGONETKA_CLIENT_ID", "FURGONETKA_CLIENT_SECRET"]),
      mocked: configuredShippingProviderId(env) !== furgonetkaProviderId,
    },
    {
      id: "smtp",
      state: missingSmtp.length > 0 ? "missing" : "ready",
      mode: null,
      missing: missingSmtp,
      mocked: false,
    },
    { id: "fakturownia", ...later, missing: [] },
    { id: "allegro", ...later, missing: [] },
  ];
}
