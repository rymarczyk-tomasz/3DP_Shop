import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { pendingOrderCookieConfig, remembersPendingOrder } from "@/lib/orders/pending-order-cookie";
import { isSameOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

const bodySchema = z.object({ token: z.string().min(1).max(64) });

// The checkout calls this right before sending the customer to the payment operator. A Server
// Action cannot set the cookie: changing cookies there refreshes the checkout, which redirects
// an emptied cart to /koszyk and, in WebKit, wins over the navigation to the operator.
export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const { token } = parsed.data;
  // The same check as the order link: format, hash lookup, constant-time compare, expiry.
  const orderId = await findOrderIdByAccessToken(token);
  const order = orderId
    ? await db.order.findUnique({ where: { id: orderId }, select: { paymentMethod: true } })
    : null;
  if (!order || !remembersPendingOrder(order.paymentMethod)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const { name, options } = pendingOrderCookieConfig();
  (await cookies()).set(name, token, options);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
