import { createP24Client } from "@/lib/integrations/p24/client";
import { p24ProviderId, readP24Config } from "@/lib/integrations/p24/config";
import { createP24PaymentProvider } from "@/lib/integrations/p24/payments";
import { paymentNotifyUrl } from "@/lib/payments/notify-url";
import type { PaymentProvider } from "@/lib/payments/types";

type Env = Record<string, string | undefined>;

// The Przelewy24 PaymentProvider from the P24_* variables, or null when they are incomplete.
export function getP24PaymentProvider(env: Env = process.env): PaymentProvider | null {
  const config = readP24Config(env);
  if (!config) {
    return null;
  }
  return createP24PaymentProvider({
    config,
    client: createP24Client({ config }),
    refundNotifyUrl: paymentNotifyUrl(p24ProviderId, env),
  });
}
