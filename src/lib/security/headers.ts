// For the addresses src/proxy.ts leaves out. They give files and data, but a missing one answers
// with the 404 page of the shop, which then runs no inline script.
export const fallbackPolicy = {
  key: "Content-Security-Policy",
  value:
    "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

// Sent with every response (next.config.ts). The Content-Security-Policy is not here: it changes
// with the request (src/proxy.ts).
export const securityHeaders = [
  // One year. Browsers ignore it over plain http, so development is not affected.
  // No includeSubDomains and no preload: the owner's other subdomains may have no HTTPS, and a
  // browser that has seen the header refuses them for a year (docs/SECURITY-REVIEW.md).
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
