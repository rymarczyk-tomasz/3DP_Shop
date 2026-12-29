import { describe, expect, it } from "vitest";
import { legalPages } from "@/content/pl/legal";
import { findAnalyticsProblems, readAnalyticsConfig } from "@/lib/analytics/config";
import { consentCookieConfig, consentValue, parseConsent } from "@/lib/analytics/consent";
import { isMeasuredPath, measuredAddress } from "@/lib/analytics/measured-pages";

describe("readAnalyticsConfig", () => {
  it("is off without a setting", () => {
    expect(readAnalyticsConfig({})).toBeNull();
    expect(readAnalyticsConfig({ GA4_MEASUREMENT_ID: " ", PLAUSIBLE_DOMAIN: "" })).toBeNull();
  });

  it("knows one service", () => {
    expect(readAnalyticsConfig({ GA4_MEASUREMENT_ID: "G-ABC1234567" })).toEqual({
      provider: "ga4",
      measurementId: "G-ABC1234567",
    });
    expect(readAnalyticsConfig({ PLAUSIBLE_DOMAIN: "sklep.example.com" })).toEqual({
      provider: "plausible",
      domain: "sklep.example.com",
    });
  });

  it.each([
    { GA4_MEASUREMENT_ID: "G-ABC1234567", PLAUSIBLE_DOMAIN: "sklep.example.com" },
    { GA4_MEASUREMENT_ID: "UA-1234-1" },
    { GA4_MEASUREMENT_ID: "G-ABCDE; script-src *" },
    { PLAUSIBLE_DOMAIN: "https://sklep.example.com" },
  ])("stays off with a wrong setting: %j", (env) => {
    expect(readAnalyticsConfig(env)).toBeNull();
    expect(findAnalyticsProblems(env)).toHaveLength(1);
  });
});

describe("measured pages", () => {
  it.each(Object.values(legalPages).map(({ path }) => path))("include %s", (path) => {
    expect(isMeasuredPath(path)).toBe(true);
  });

  it.each([
    "/",
    "/sklep",
    "/produkt/uchwyt",
    "/kategoria/organizery",
    "/poradnik",
    "/poradnik/artykul",
  ])("include %s", (path) => {
    expect(isMeasuredPath(path)).toBe(true);
  });

  it.each([
    "/szukaj",
    "/koszyk",
    "/kasa",
    "/zamowienie/token",
    "/konto",
    "/konto/usun",
    "/logowanie",
    "/nowe-haslo",
    "/admin",
    "/dev/ui",
    "/nowa-strona",
  ])("leave out %s", (path) => {
    expect(isMeasuredPath(path)).toBe(false);
  });

  it("give away no parameter but the campaign", () => {
    const address = (path: string) => measuredAddress(new URL(path, "https://sklep.example.com"));
    expect(address("/sklep?sort=cena&q=jan%40example.com")).toBe("https://sklep.example.com/sklep");
    expect(address("/?utm_source=allegro&gclid=1&utm_id=2#x")).toBe(
      "https://sklep.example.com/?utm_source=allegro",
    );
  });
});

describe("the consent cookie", () => {
  const choice = { version: "2026-12-ga4", granted: true, id: crypto.randomUUID() };

  it("comes back as it was written", () => {
    expect(parseConsent(consentValue(choice))).toEqual(choice);
    expect(parseConsent(consentValue({ ...choice, granted: false }))?.granted).toBe(false);
    const withdrawn = { ...choice, granted: false, unsaved: true as const };
    expect(parseConsent(consentValue(withdrawn))).toEqual(withdrawn);
  });

  it.each([undefined, "", "granted", `v.yes.${choice.id}`, "v.granted.<script>"])(
    "is no choice when it is %j",
    (value) => {
      expect(parseConsent(value)).toBeNull();
    },
  );

  it("is readable by the script, but strict in every other way", () => {
    expect(consentCookieConfig("production")).toMatchObject({
      name: "__Host-consent",
      options: { httpOnly: false, secure: true, sameSite: "lax", path: "/" },
    });
    expect(consentCookieConfig("development").options.secure).toBe(false);
  });
});
