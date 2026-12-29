import { consentCookieConfig, consentValue, consentVersion } from "../../src/lib/analytics/consent";

export const e2eMeasurementId = "G-E2ETESTONLY";

const { name } = consentCookieConfig("test");
const version = consentVersion({ provider: "ga4", measurementId: e2eMeasurementId });
const id = "00000000-0000-4000-8000-000000000000";

// The browser of someone who refused analytics before the test.
export const refusedAnalytics = (port: number) => ({
  cookies: [
    {
      name,
      value: consentValue({ version, granted: false, id }),
      domain: "localhost",
      path: "/",
      expires: -1,
      httpOnly: false,
      secure: true,
      sameSite: "Lax" as const,
    },
  ],
  origins: [{ origin: `https://localhost:${port}`, localStorage: [] }],
});
