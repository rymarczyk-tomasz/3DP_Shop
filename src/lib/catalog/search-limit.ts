import { isWithinIpLimit } from "@/lib/ip-limit";
import type { RateLimitRule } from "@/lib/rate-limit";

// Against scripts: a search reads the whole catalogue. Two a second is far above what the customers
// behind one address of a mobile network do.
export const searchesPerIp: RateLimitRule = { limit: 120, windowMs: 60 * 1000 };

export const isSearchAllowed = () => isWithinIpLimit("search:ip", searchesPerIp);
