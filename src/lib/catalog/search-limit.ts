import { headers } from "next/headers";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";

// Against scripts: a search reads the whole catalogue. Two a second is far above what the customers
// behind one address of a mobile network do.
export const searchesPerIp: RateLimitRule = { limit: 120, windowMs: 60 * 1000 };

export async function isSearchAllowed(): Promise<boolean> {
  const ip = clientIpFrom(await headers());
  return !ip || (await consumeRateLimit(`search:ip:${hmacSha256(ip)}`, searchesPerIp)).allowed;
}
