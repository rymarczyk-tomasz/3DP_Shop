// Sent with every response (next.config.ts). The Content-Security-Policy is not here: it changes
// with the request (src/proxy.ts).
export const securityHeaders = [
  // One year. Browsers ignore it over plain http, so development is not affected.
  // TODO(owner): add includeSubDomains once every subdomain has HTTPS (stage 15b).
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // For browsers that do not know frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  // Location is for "near me" on the map of parcel lockers, which the browser still asks about.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), payment=(), usb=(), browsing-topics=(), geolocation=(self)",
  },
];
