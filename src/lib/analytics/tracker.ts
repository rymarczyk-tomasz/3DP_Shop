import type { AnalyticsConfig } from "./config";
import { isMeasuredPath, measuredAddress } from "./measured-pages";

// Browser only. Nothing here runs before the visitor agrees: the script of the service is added to
// the page by startAnalytics(), never by the server.

type Plausible = ((event: string, options: { u: string }) => void) & { q?: unknown[] };

declare global {
  interface Window {
    dataLayer?: unknown[];
    plausible?: Plausible;
  }
}

let running: AnalyticsConfig | null = null;
let lastAddress: string | null = null;

function addScript(src: string, data: Record<string, string> = {}): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  Object.assign(script.dataset, data);
  document.head.append(script);
}

// Google reads the arguments object itself, not an array.
const gtag: (...args: unknown[]) => void = function () {
  window.dataLayer ??= [];
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
};

// Google's own switch: while it is true, the tag sends nothing.
function pauseGoogle(measurementId: string, paused: boolean): void {
  (window as unknown as Record<string, boolean>)[`ga-disable-${measurementId}`] = paused;
}

// Consent Mode v2: everything is denied first, then only statistics are allowed. The shop has no
// advertising, so the three advertising signals stay denied.
function startGoogle(measurementId: string, address: string): void {
  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
  });
  gtag("consent", "update", { analytics_storage: "granted" });
  gtag("js", new Date());
  gtag("config", measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: address,
  });
  addScript(`https://www.googletagmanager.com/gtag/js?id=${measurementId}`);
}

function startPlausible(domain: string): void {
  if (!window.plausible) {
    const queue: unknown[] = [];
    window.plausible = Object.assign((...args: unknown[]) => void queue.push(args), { q: queue });
  }
  // The "manual" script reports no page by itself.
  addScript("https://plausible.io/js/script.manual.js", { domain });
}

function parseUrl(href: string): URL | null {
  try {
    return new URL(href, window.location.href);
  } catch {
    return null;
  }
}

// The services read document.referrer themselves. After a full load from, say, the search or the
// panel it is an address they must not see, so nothing starts until the next full load. The same
// goes for the query of another site, which browsers leave out unless that site asks for it.
function hasPrivateReferrer(): boolean {
  const referrer = document.referrer ? parseUrl(document.referrer) : null;
  if (!referrer) return false;
  if (referrer.origin !== window.location.origin) return referrer.search !== "";
  return !isMeasuredPath(referrer.pathname) || measuredAddress(referrer) !== referrer.href;
}

export const isTracking = () => running !== null;

// Call only with the visitor's consent. Counts one view of the current page, if it is measured.
export function trackPage(config: AnalyticsConfig): void {
  const url = new URL(window.location.href);
  if (!isMeasuredPath(url.pathname)) return;
  const address = measuredAddress(url);
  if (!running) {
    if (hasPrivateReferrer()) return;
    running = config;
    if (config.provider === "ga4") startGoogle(config.measurementId, address);
    else startPlausible(config.domain);
  }
  if (config.provider === "ga4") pauseGoogle(config.measurementId, false);
  if (address === lastAddress) return;
  lastAddress = address;
  if (config.provider === "plausible") {
    window.plausible?.("pageview", { u: address });
    return;
  }
  // Only the site a visitor came from goes out: neither its page nor an address of the shop.
  const from = document.referrer ? parseUrl(document.referrer) : null;
  const referrer = from && from.origin !== url.origin ? `${from.origin}/` : "";
  gtag("set", { page_location: address, page_referrer: referrer });
  gtag("event", "page_view", { page_location: address, page_referrer: referrer });
}

// Runs before the address changes (src/instrumentation-client.ts), because Google's script may
// look at a new address by itself. The next measured page turns it on again.
export function pauseForNavigation(href: string): void {
  if (!running) return;
  const url = parseUrl(href);
  if (url && isMeasuredPath(url.pathname)) return;
  lastAddress = null;
  if (running.provider === "ga4") pauseGoogle(running.measurementId, true);
}

// The script of a service cannot be unloaded, so reload the page after this.
// Google's cookies are set on the widest domain it can, so every parent domain is tried.
export function forgetAnalytics(): void {
  if (running?.provider === "ga4") pauseGoogle(running.measurementId, true);
  const names = document.cookie
    .split("; ")
    .map((cookie) => cookie.split("=")[0]!)
    .filter((name) => /^_ga(_|$)/.test(name));
  const labels = window.location.hostname.split(".");
  const domains = labels.map((_, index) => `; domain=${labels.slice(index).join(".")}`);
  for (const name of names) {
    for (const domain of ["", ...domains]) {
      document.cookie = `${name}=; max-age=0; path=/${domain}`;
    }
  }
}
