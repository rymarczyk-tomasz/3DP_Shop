import type { AnalyticsConfig } from "@/lib/analytics/config";
import { themeScriptHash } from "@/lib/theme-script";

// The Content-Security-Policy of the pages (docs/ARCHITECTURE.md, section 8). Pages with a
// customer's data render on every request, so their scripts carry a nonce. A page of the catalogue
// can come from the ISR cache, where a nonce would be the same for everyone, so its policy allows
// inline scripts and limits only where code and data come from.

const nonceRoots = [
  "/admin",
  "/konto",
  "/koszyk",
  "/kasa",
  "/zamowienie",
  "/logowanie",
  "/rejestracja",
  "/reset-hasla",
  "/nowe-haslo",
  // With a token in the address. Not the page /newsletter itself, which comes from the cache.
  "/newsletter/wypisz",
  "/newsletter/potwierdz",
  "/opinie/rezygnacja",
];

export function needsNonce(pathname: string): boolean {
  let path = pathname;
  try {
    // "/k%61sa" is the checkout too.
    path = decodeURIComponent(pathname);
  } catch {
    // Not a valid address; the page answers 400 or 404.
  }
  return nonceRoots.some((root) => path === root || path.startsWith(`${root}/`));
}

export type CspSettings = {
  // null: the policy of the catalogue.
  nonce: string | null;
  analytics: AnalyticsConfig | null;
  // Furgonetka's points map, when the checkout offers it.
  pickupMap: boolean;
  // Where a form may lead besides the shop: the payment operator.
  paymentOrigin: string | null;
  isDevelopment: boolean;
};

type Sources = { script?: string[]; connect?: string[]; img?: string[] };

const analyticsSources: Record<AnalyticsConfig["provider"], Sources> = {
  // https://developers.google.com/tag-platform/security/guides/csp
  ga4: {
    script: ["https://*.googletagmanager.com"],
    connect: [
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://*.googletagmanager.com",
    ],
    img: ["https://*.google-analytics.com", "https://*.googletagmanager.com"],
  },
  plausible: { script: ["https://plausible.io"], connect: ["https://plausible.io"] },
};

// What the map script really asks for (docs/FURGONETKA.md). Its error reports to a third company
// are left out on purpose: the map works without them.
const mapSources = {
  script: ["https://furgonetka.pl", "blob:"],
  connect: [
    "https://furgonetka.pl",
    "https://c.furgonetka.pl",
    "https://api.furgonetka.pl",
    "https://api.sandbox.furgonetka.pl",
  ],
  img: ["https://furgonetka.pl", "https://c.furgonetka.pl"],
  style: ["https://fonts.googleapis.com"],
  font: ["https://fonts.gstatic.com"],
  worker: ["blob:"],
};

export function contentSecurityPolicy(settings: CspSettings): string {
  const { nonce, analytics, pickupMap, paymentOrigin, isDevelopment } = settings;
  const service = analytics ? analyticsSources[analytics.provider] : {};
  const map = pickupMap ? mapSources : null;

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      // With 'strict-dynamic' only a script that already runs may add another one, such as the map.
      ...(nonce
        ? [`'nonce-${nonce}'`, themeScriptHash, "'strict-dynamic'"]
        : ["'unsafe-inline'", ...(service.script ?? []), ...(map?.script ?? [])]),
      // React's error messages in development.
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ],
    // Inline styles come from React, Radix, dnd-kit and the editor, also as style attributes, which
    // take no nonce.
    "style-src": ["'self'", "'unsafe-inline'", ...(map?.style ?? [])],
    "img-src": ["'self'", "data:", ...(service.img ?? []), ...(map?.img ?? [])],
    "font-src": ["'self'", ...(map?.font ?? [])],
    "connect-src": [
      "'self'",
      ...(service.connect ?? []),
      ...(map?.connect ?? []),
      ...(isDevelopment ? ["ws:"] : []),
    ],
    "worker-src": map?.worker ?? ["'none'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'", ...(paymentOrigin ? [paymentOrigin] : [])],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
}
