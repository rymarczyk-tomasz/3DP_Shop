type Env = Record<string, string | undefined>;

export const p24ProviderId = "p24";

export type P24Config = {
  sandbox: boolean;
  merchantId: number;
  posId: number;
  crc: string;
  apiKey: string;
  // The payment panel (trnRequest) lives on this host, the REST API under /api/v1.
  baseUrl: string;
};

const variableNames = ["P24_MERCHANT_ID", "P24_POS_ID", "P24_CRC", "P24_API_KEY"] as const;

export function missingP24Variables(env: Env = process.env): string[] {
  return variableNames.filter((name) => !env[name]?.trim());
}

function positiveInteger(value: string | undefined): number | null {
  const number = Number(value?.trim());
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

// Sandbox unless P24_SANDBOX is explicitly "false", so a missing setting never reaches the
// production account. Returns null when a key is missing or an ID is not a number.
export function readP24Config(env: Env = process.env): P24Config | null {
  const merchantId = positiveInteger(env.P24_MERCHANT_ID);
  const posId = positiveInteger(env.P24_POS_ID);
  const crc = env.P24_CRC?.trim();
  const apiKey = env.P24_API_KEY?.trim();
  if (!merchantId || !posId || !crc || !apiKey) {
    return null;
  }
  const sandbox = env.P24_SANDBOX !== "false";
  return {
    sandbox,
    merchantId,
    posId,
    crc,
    apiKey,
    baseUrl: sandbox ? "https://sandbox.przelewy24.pl" : "https://secure.przelewy24.pl",
  };
}

export function requireP24Config(env: Env = process.env): P24Config {
  const config = readP24Config(env);
  if (!config) {
    throw new Error(
      "P24_MERCHANT_ID, P24_POS_ID, P24_CRC and P24_API_KEY must be set, with numeric IDs",
    );
  }
  return config;
}
