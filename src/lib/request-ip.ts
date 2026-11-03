// In production the app sits behind one reverse proxy (Caddy), which appends the client address
// to X-Forwarded-For. Anything to the left of that entry came from the client and is ignored.
export function clientIpFrom(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last || headers.get("x-real-ip")?.trim() || null;
}
