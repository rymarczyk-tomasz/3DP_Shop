import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, type CspSettings, needsNonce } from "@/lib/security/csp";
import { themeScript, themeScriptHash } from "@/lib/theme-script";
import nextConfig from "../../next.config";

const settings: CspSettings = {
  nonce: null,
  analytics: null,
  pickupMap: false,
  paymentOrigin: null,
  isDevelopment: false,
};
const directive = (policy: string, name: string) =>
  policy
    .split("; ")
    .find((entry) => entry.startsWith(`${name} `))
    ?.split(" ")
    .slice(1);

describe("contentSecurityPolicy", () => {
  it("allows only the shop itself by default", () => {
    const policy = contentSecurityPolicy(settings);
    expect(policy).not.toMatch(/https?:|\*|unsafe-eval|ws:/);
    expect(directive(policy, "script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(directive(policy, "connect-src")).toEqual(["'self'"]);
    expect(directive(policy, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(policy, "object-src")).toEqual(["'none'"]);
    expect(directive(policy, "form-action")).toEqual(["'self'"]);
  });

  it("takes no inline script without the nonce on a page with customer data", () => {
    const policy = contentSecurityPolicy({ ...settings, nonce: "abc", pickupMap: true });
    expect(directive(policy, "script-src")).toEqual([
      "'self'",
      "'nonce-abc'",
      themeScriptHash,
      "'strict-dynamic'",
    ]);
  });

  it("adds a service only when the shop uses it", () => {
    const ga4 = { provider: "ga4", measurementId: "G-ABC1234567" } as const;
    const policy = contentSecurityPolicy({
      ...settings,
      analytics: ga4,
      pickupMap: true,
      paymentOrigin: "https://sandbox.przelewy24.pl",
    });
    expect(directive(policy, "script-src")).toEqual(
      expect.arrayContaining(["https://*.googletagmanager.com", "https://furgonetka.pl"]),
    );
    expect(directive(policy, "connect-src")).toEqual(
      expect.arrayContaining(["https://*.google-analytics.com", "https://api.furgonetka.pl"]),
    );
    expect(directive(policy, "worker-src")).toEqual(["blob:"]);
    expect(directive(policy, "form-action")).toEqual(["'self'", "https://sandbox.przelewy24.pl"]);
  });

  it("allows eval in development only", () => {
    expect(contentSecurityPolicy({ ...settings, isDevelopment: true })).toContain("'unsafe-eval'");
  });
});

describe("needsNonce", () => {
  it.each([
    "/kasa",
    "/konto",
    "/konto/dane",
    "/admin/zamowienia/1",
    "/k%61sa",
    "/nowe-haslo",
    "/newsletter/wypisz/token",
    "/newsletter/potwierdz/token",
    "/opinie/rezygnacja/token",
    "/zamowienie/token/opinia",
  ])("is true for %s", (path) => expect(needsNonce(path)).toBe(true));
  it.each(["/", "/produkt/kasa", "/konto-usuniete", "/kontakt", "/newsletter", "/%E0%A4%A"])(
    "is false for %s",
    (path) => expect(needsNonce(path)).toBe(false),
  );
});

describe("the theme script", () => {
  it("is allowed by the hash of exactly this text", () => {
    const hash = createHash("sha256").update(themeScript).digest("base64");
    expect(themeScriptHash).toBe(`'sha256-${hash}'`);
  });
});

describe("headers of every response", () => {
  it("come first, so a stricter rule of one address wins", async () => {
    const [first, ...others] = (await nextConfig.headers?.()) ?? [];
    expect(first?.source).toBe("/:path*");
    expect(first?.headers.map(({ key }) => key)).toEqual([
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "X-Frame-Options",
      "Permissions-Policy",
    ]);
    expect(others.find(({ source }) => source === "/zamowienie/:path*")?.headers).toContainEqual({
      key: "Referrer-Policy",
      value: "no-referrer",
    });
  });
});
