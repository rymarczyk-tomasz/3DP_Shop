import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { ConsentType } from "@/generated/prisma/enums";
import { readAnalyticsConfig } from "@/lib/analytics/config";
import {
  consentCookieConfig,
  consentValue,
  consentVersion,
  parseConsent,
} from "@/lib/analytics/consent";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { noStore, refuse } from "@/lib/route-response";
import { isSameOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

const perIp = { limit: 30, windowMs: 60 * 60 * 1000 };

const inputSchema = z.object({ version: z.string().max(40), granted: z.boolean() });

// POST /api/consent: the choice from the cookie banner. The row has a random id only, the same as in
// the cookie: no account, no e-mail and no IP address, so it is not in the customer's records
// (docs/SECURITY.md, section 1).
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse("forbidden", 403);
  try {
    const config = readAnalyticsConfig();
    if (!config) return refuse("not_found", 404);
    const input = inputSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return refuse("invalid_input", 400);
    const { version, granted } = input.data;
    // The visitor answered another question than the one in force.
    if (version !== consentVersion(config)) return refuse("outdated", 409);

    const ip = clientIpFrom(request.headers) ?? "unknown";
    const { allowed } = await consumeRateLimit(`consent:ip:${hmacSha256(ip)}`, perIp);
    if (!allowed) return refuse("rate_limited", 429);

    const { name, options } = consentCookieConfig();
    const store = await cookies();
    // One id for all choices of a browser, so a later withdrawal belongs to the consent.
    const id = parseConsent(store.get(name)?.value)?.id ?? randomUUID();
    await db.consent.create({
      data: {
        type: ConsentType.COOKIES_ANALYTICS,
        granted,
        documentVersion: version,
        source: "cookie-banner",
        anonymousId: id,
      },
    });
    const choice = { version, granted, id };
    store.set(name, consentValue(choice), options);
    return Response.json(choice, { headers: noStore });
  } catch (error) {
    console.error("[consent] failed", error instanceof Error ? error.name : "unknown");
    return refuse("unavailable", 503);
  }
}
