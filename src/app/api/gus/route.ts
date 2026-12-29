import { z } from "zod";
import { lookUpCompany } from "@/lib/company-lookup/lookup";
import type { CompanyLookupError } from "@/lib/company-lookup/types";
import { hmacSha256 } from "@/lib/crypto";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { noStore, refuse } from "@/lib/route-response";
import { isSameOrigin } from "@/lib/same-origin";
import { nipSchema } from "@/lib/validation/checkout";

export const runtime = "nodejs";

// Tight on purpose: the whole shop has fewer than 100 searches a day, so one address must not be
// able to use them up.
const perIp: Record<string, RateLimitRule> = {
  ip: { limit: 10, windowMs: 15 * 60 * 1000 },
  "ip-day": { limit: 20, windowMs: 24 * 60 * 60 * 1000 },
};

const inputSchema = z.object({ nip: z.string().max(30).pipe(nipSchema) });

const statuses: Record<CompanyLookupError, number> = {
  invalid_nip: 400,
  not_found: 404,
  rate_limited: 429,
  unavailable: 503,
};
const refuseLookup = (error: CompanyLookupError) => refuse(error, statuses[error]);

// POST /api/gus: the name and address of a company by its NIP, for the forms with invoice data.
// Anyone can call it. A POST, so the NIP gets into no address and no access log.
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse("forbidden", 403);
  try {
    // Checked before anything is counted or asked.
    const input = inputSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return refuseLookup("invalid_nip");
    const ip = clientIpFrom(request.headers) ?? "unknown";
    for (const [name, rule] of Object.entries(perIp)) {
      const { allowed } = await consumeRateLimit(`company-lookup:${name}:${hmacSha256(ip)}`, rule);
      if (!allowed) return refuseLookup("rate_limited");
    }
    const result = await lookUpCompany(input.data.nip);
    if ("error" in result) return refuseLookup(result.error);
    return Response.json(result, { headers: noStore });
  } catch (error) {
    console.error("[company-lookup] failed", error instanceof Error ? error.name : "unknown");
    return refuseLookup("unavailable");
  }
}
