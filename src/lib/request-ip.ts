import { isIP } from "node:net";

// The app sits behind exactly one reverse proxy (deploy/caddy/Caddyfile), which replaces
// X-Forwarded-For with the address of the client. If another proxy or a CDN ever stands in front
// of it, both this function and the Caddyfile have to change (docs/DEPLOYMENT.md).
//
// Only the last entry counts: anything to the left of it came from the client. No other header is
// read, because a client could set it.
export function clientIpFrom(headers: Headers): string | null {
  const last = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  // An IPv4 address as a socket that also listens on IPv6 reports it.
  const address = last.replace(/^::ffff:(?=\d+\.)/i, "");
  return isIP(address) ? address : null;
}
