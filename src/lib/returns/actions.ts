"use server";

import { runAfterResponse } from "@/lib/after-response";
import { deliverReturnNotifications, notifySafely } from "@/lib/notifications/orders";
import { authorizeOrder, type OrderAccessRules } from "@/lib/orders/authorize-order";
import { createReturnRequest } from "@/lib/returns/create-return";
import type { ReturnActionResult } from "@/lib/types/returns";
import { returnRequestSchema } from "@/lib/validation/returns";

const day = 24 * 60 * 60 * 1000;

const accessRules: OrderAccessRules = {
  purpose: "returns",
  perUser: { limit: 10, windowMs: day },
  perToken: { limit: 5, windowMs: day },
  perIp: { limit: 20, windowMs: day },
};

async function submit(target: unknown, input: unknown): Promise<ReturnActionResult> {
  const access = await authorizeOrder(target, accessRules);
  if (!access.ok) return access;
  const parsed = returnRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  try {
    const result = await createReturnRequest(access.orderId, parsed.data);
    if (!result.ok) return result;
    // The rows are queued already; a failed send stays for the retry job.
    await runAfterResponse(() => notifySafely(() => deliverReturnNotifications(result.id)));
    return { ok: true, number: result.number };
  } catch (error) {
    // No form content in the log: the description may hold personal data.
    console.error("return request failed", error instanceof Error ? error.name : error);
    return { ok: false, error: "server_error" };
  }
}

// From /konto: the order must belong to the signed-in customer.
export async function createAccountReturnAction(
  orderNumber: unknown,
  input: unknown,
): Promise<ReturnActionResult> {
  return submit({ kind: "account", orderNumber }, input);
}

// From the guest order page: the order link's token is the only proof of access.
export async function createGuestReturnAction(
  token: unknown,
  input: unknown,
): Promise<ReturnActionResult> {
  return submit({ kind: "guest", token }, input);
}
