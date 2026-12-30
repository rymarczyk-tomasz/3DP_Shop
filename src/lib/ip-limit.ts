import { headers } from "next/headers";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";

// A limit of its own for every name and address, against scripts. The address is kept as an HMAC.
export async function isWithinIpLimit(name: string, rule: RateLimitRule): Promise<boolean> {
  const ip = clientIpFrom(await headers());
  return !ip || (await consumeRateLimit(`${name}:${hmacSha256(ip)}`, rule)).allowed;
}
