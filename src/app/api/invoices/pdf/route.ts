import { z } from "zod";
import { authorizeUser } from "@/lib/account/guard";
import { hmacSha256 } from "@/lib/crypto";
import { invoicePdfResponse } from "@/lib/invoices/pdf-response";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { refuse } from "@/lib/route-response";
import { isSameOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

// Every download asks the provider.
const perIp: RateLimitRule = { limit: 30, windowMs: 15 * 60 * 1000 };

const inputSchema = z.object({
  invoiceId: z.string().min(1).max(64),
  // From the order page. Checked in full by findOrderIdByAccessToken().
  token: z.string().min(1).max(200).optional(),
});

// Whose documents may be read: the order behind the token, or the orders of the signed-in customer.
async function readerOf(
  request: Request,
  token: string | undefined,
): Promise<{ id: string } | { userId: string } | null> {
  if (token !== undefined) {
    const id = await findOrderIdByAccessToken(token);
    return id === null ? null : { id };
  }
  const user = await authorizeUser(request.headers);
  return user && { userId: user.id };
}

// POST /api/invoices/pdf: an invoice for the customer. A POST, so neither the token of the order
// nor the id of the document gets into an address, and with it into logs. Someone else's document
// answers like one that does not exist.
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse("unauthorized", 403);
  try {
    const ip = clientIpFrom(request.headers) ?? "unknown";
    const { allowed } = await consumeRateLimit(`invoice-pdf:ip:${hmacSha256(ip)}`, perIp);
    if (!allowed) return refuse("rate_limited", 429);
    const input = inputSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return refuse("not_found", 404);
    const { invoiceId, token } = input.data;
    const order = await readerOf(request, token);
    // An order link that has expired is no reason to sign in.
    if (!order) return token ? refuse("not_found", 404) : refuse("unauthorized", 401);
    return await invoicePdfResponse(invoiceId, { onlyFinal: true, order });
  } catch (error) {
    console.error("[invoice] PDF failed", error instanceof Error ? error.name : "unknown");
    return refuse("server_error", 500);
  }
}
