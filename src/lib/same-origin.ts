// Browsers send Sec-Fetch-Site on every fetch (Safari since 16.4); without it the Origin must
// match the host. For Route Handlers that act on cookies; Server Actions check this on their own.
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) {
    return site === "same-origin";
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return origin !== null && host !== null && URL.parse(origin)?.host === host;
}
