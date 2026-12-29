// Analytics are optional: without a setting the shop loads no such script, sets no such cookie
// and asks for no consent. One service at most (docs/ARCHITECTURE.md, "Zgoda na analitykę").

type Env = Record<string, string | undefined>;

export type AnalyticsConfig =
  { provider: "ga4"; measurementId: string } | { provider: "plausible"; domain: string };

const measurementIdPattern = /^G-[A-Z0-9]{4,20}$/;
const domainPattern = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

// Read at request time, so turning analytics on or off needs a restart but no new build.
export function readAnalyticsConfig(env: Env = process.env): AnalyticsConfig | null {
  if (findAnalyticsProblems(env).length > 0) return null;
  const measurementId = env.GA4_MEASUREMENT_ID?.trim();
  if (measurementId) return { provider: "ga4", measurementId };
  const domain = env.PLAUSIBLE_DOMAIN?.trim();
  return domain ? { provider: "plausible", domain } : null;
}

// Messages for src/lib/env-check.ts, without values.
export function findAnalyticsProblems(env: Env = process.env): string[] {
  const measurementId = env.GA4_MEASUREMENT_ID?.trim();
  const domain = env.PLAUSIBLE_DOMAIN?.trim();
  return [
    ...(measurementId && domain ? ["Set GA4_MEASUREMENT_ID or PLAUSIBLE_DOMAIN, not both"] : []),
    ...(measurementId && !measurementIdPattern.test(measurementId)
      ? ["GA4_MEASUREMENT_ID must look like G-XXXXXXXXXX"]
      : []),
    ...(domain && !domainPattern.test(domain)
      ? ["PLAUSIBLE_DOMAIN must be a domain without https://"]
      : []),
  ];
}
