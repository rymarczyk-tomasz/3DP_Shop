type Env = Record<string, string | undefined>;

export const fakturowniaProviderId = "fakturownia";

export type FakturowniaConfig = {
  // https://<account>.fakturownia.pl
  baseUrl: string;
  apiToken: string;
  // Every document goes to KSeF, and the customer gets it only with a KSeF number.
  // "demo" is for trying the connection out on a test account.
  ksef: "off" | "production" | "demo";
};

const ksefModes: Record<string, FakturowniaConfig["ksef"]> = {
  "": "off",
  false: "off",
  true: "production",
  demo: "demo",
};

export const readKsefMode = (env: Env = process.env): FakturowniaConfig["ksef"] | null =>
  ksefModes[env.FAKTUROWNIA_KSEF?.trim() ?? ""] ?? null;

const variableNames = ["FAKTUROWNIA_DOMAIN", "FAKTUROWNIA_API_TOKEN"] as const;

export function missingFakturowniaVariables(env: Env = process.env): string[] {
  return variableNames.filter((name) => !env[name]?.trim());
}

// "mojafirma" or "mojafirma.fakturownia.pl". Nothing else, so the token never leaves for another
// host.
const accountPattern = /^([a-z0-9][a-z0-9-]*)(?:\.fakturownia\.pl)?$/i;

export function readFakturowniaConfig(env: Env = process.env): FakturowniaConfig | null {
  const account = accountPattern.exec(env.FAKTUROWNIA_DOMAIN?.trim() ?? "")?.[1];
  const apiToken = env.FAKTUROWNIA_API_TOKEN?.trim();
  if (!account || !apiToken) return null;
  return {
    baseUrl: `https://${account.toLowerCase()}.fakturownia.pl`,
    apiToken,
    ksef: readKsefMode(env) ?? "off",
  };
}
