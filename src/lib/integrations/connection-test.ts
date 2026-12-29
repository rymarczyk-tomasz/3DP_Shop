import { z } from "zod";
import type { ShippingCarrier } from "@/generated/prisma/enums";
import { mailer } from "@/lib/email/mailer";
import {
  createFakturowniaClient,
  FakturowniaApiError,
} from "@/lib/integrations/fakturownia/client";
import { readFakturowniaConfig } from "@/lib/integrations/fakturownia/config";
import { FurgonetkaApiError } from "@/lib/integrations/furgonetka/client";
import { furgonetkaProviderId } from "@/lib/integrations/furgonetka/config";
import { FurgonetkaAuthError } from "@/lib/integrations/furgonetka/oauth";
import { createP24Client, P24ApiError } from "@/lib/integrations/p24/client";
import { readP24Config } from "@/lib/integrations/p24/config";
import { getShippingProviderById } from "@/lib/shipping/registry";
import type { ConnectionTestOutcome } from "@/lib/types/admin-shipping";
import type { TestableIntegration } from "@/lib/validation/shipping-form";

// "Testuj połączenie". Every test only reads: no payment, no parcel and no e-mail. The answer is
// one of a few words; what the operator or the server really said stays here, because it may quote
// what was sent.

type Outcome = {
  outcome: ConnectionTestOutcome;
  // What the account at the broker offers.
  carriers?: ShippingCarrier[];
};

const testAccessSchema = z.object({ data: z.literal(true) });

const isRefused = (status: number) => status === 401 || status === 403;

async function testP24(): Promise<Outcome> {
  const config = readP24Config();
  if (!config) return { outcome: "not_configured" };
  try {
    const answer = await createP24Client({ config }).json("GET", "/testAccess");
    return { outcome: testAccessSchema.safeParse(answer).success ? "ok" : "wrong_keys" };
  } catch (error) {
    const refused = error instanceof P24ApiError && isRefused(error.status);
    return { outcome: refused ? "wrong_keys" : "no_answer" };
  }
}

const furgonetkaOutcomes = {
  invalid_client: "wrong_keys",
  not_connected: "not_connected",
  reauth_required: "reauth_required",
  provider_error: "no_answer",
} as const;

async function testFurgonetka(): Promise<Outcome> {
  const provider = getShippingProviderById(furgonetkaProviderId);
  if (!provider) return { outcome: "not_configured" };
  try {
    const methods = await provider.listMethods();
    return { outcome: "ok", carriers: methods.map(({ carrier }) => carrier) };
  } catch (error) {
    if (error instanceof FurgonetkaAuthError) return { outcome: furgonetkaOutcomes[error.reason] };
    const refused = error instanceof FurgonetkaApiError && isRefused(error.status);
    return { outcome: refused ? "reauth_required" : "no_answer" };
  }
}

// The companies set up in the account: no invoice and no customer is read.
async function testFakturownia(): Promise<Outcome> {
  const config = readFakturowniaConfig();
  if (!config) return { outcome: "not_configured" };
  try {
    const answer = await createFakturowniaClient({ config }).json("GET", "/departments.json");
    return { outcome: Array.isArray(answer) ? "ok" : "no_answer" };
  } catch (error) {
    const refused = error instanceof FakturowniaApiError && isRefused(error.status);
    return { outcome: refused ? "wrong_keys" : "no_answer" };
  }
}

async function testSmtp(): Promise<Outcome> {
  if (!process.env.SMTP_HOST?.trim() || !process.env.MAIL_FROM?.trim()) {
    return { outcome: "not_configured" };
  }
  try {
    await mailer.verify();
    return { outcome: "ok" };
  } catch (error) {
    const refused = (error as { code?: unknown }).code === "EAUTH";
    return { outcome: refused ? "wrong_keys" : "no_answer" };
  }
}

const tests: Record<TestableIntegration, () => Promise<Outcome>> = {
  p24: testP24,
  furgonetka: testFurgonetka,
  smtp: testSmtp,
  fakturownia: testFakturownia,
};

export const testConnection = (integration: TestableIntegration): Promise<Outcome> =>
  tests[integration]();
