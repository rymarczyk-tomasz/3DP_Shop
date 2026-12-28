"use server";

import { z } from "zod";
import {
  changeOf,
  type OrderActionResult,
  orderSchema,
  refuse,
  runOrderAction,
} from "@/lib/admin/run-order-action";
import { db } from "@/lib/db";
import { createRefund, RefundError } from "@/lib/orders/create-refund";
import { settleRefund } from "@/lib/orders/settle-refund";
import { submitRefund } from "@/lib/orders/submit-refund";

export type RefundOutcome = "succeeded" | "pending" | "not_sent" | "held" | "conflict";

// A counter of its own: a stolen session must not become a way to empty the operator's account.
const refundLimit = { key: "refund", rule: { limit: 30, windowMs: 15 * 60 * 1000 } };

const refundSchema = orderSchema.extend({
  what: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("order"),
      selections: z
        .array(
          z.object({
            orderItemId: z.string().min(1).max(64),
            quantity: z.number().int().positive().max(100_000),
          }),
        )
        .max(100),
      includeShipping: z.boolean(),
      returnRequestId: z.string().min(1).max(64).optional(),
    }),
    z.object({ kind: z.literal("overpayment"), paymentId: z.string().min(1).max(64) }),
  ]),
  // How many refunds the form was opened with. The amount itself is counted on the server.
  seenRefundCount: z.number().int().nonnegative(),
  // Only compared with that count's result, never used as the amount.
  seenAmountGross: z.number().int().nonnegative(),
  transfer: z
    .object({
      day: z.iso.date(),
      reference: z
        .string()
        .trim()
        .max(140)
        .transform((text) => text || null),
    })
    .optional(),
});

export async function refundOrder(input: unknown): OrderActionResult<{ outcome: RefundOutcome }> {
  return runOrderAction(
    "order-refund",
    refundSchema,
    input,
    async (data, context) => {
      try {
        const { outcome } = await createRefund(data, changeOf(context));
        return outcome === "failed" ? refuse("refund_rejected") : { outcome };
      } catch (error) {
        if (error instanceof RefundError) refuse(error.reason);
        throw error;
      }
    },
    refundLimit,
  );
}

const oneRefundSchema = orderSchema.extend({ refundId: z.string().min(1).max(64) });

// The refund has to belong to the order on the screen.
async function requireRefund({ orderId, refundId }: z.output<typeof oneRefundSchema>) {
  const refund = await db.refund.findFirst({
    where: { id: refundId, orderId },
    select: { id: true },
  });
  if (!refund) refuse("not_found");
}

// AdminRefund.heldAt of the page. A hold put on since then stops the call.
const retrySchema = oneRefundSchema.extend({ seenHeldAt: z.date().nullable() });

// The same call as the retry job makes, with the same id, only without the wait.
export async function retryRefund(input: unknown): OrderActionResult<{ outcome: RefundOutcome }> {
  return runOrderAction(
    "order-refund-retry",
    retrySchema,
    input,
    async (data, context) => {
      await requireRefund(data);
      const outcome = await submitRefund(data.refundId, {
        ...changeOf(context),
        seenHeldAt: data.seenHeldAt,
      });
      if (outcome === "failed") refuse("refund_rejected");
      if (outcome === "skipped") refuse("refund_settled");
      if (outcome === "held") refuse("refund_held");
      if (outcome === "hold_changed") refuse("refund_changed");
      if (outcome === "no_money_left") refuse("refund_exceeds_payment");
      return { outcome };
    },
    refundLimit,
  );
}

const resolveSchema = oneRefundSchema.extend({ outcome: z.enum(["succeeded", "failed"]) });

// For a refund whose notification never came: the admin has checked it in the operator's panel.
export async function resolveRefund(input: unknown): OrderActionResult {
  return runOrderAction(
    "order-refund-resolve",
    resolveSchema,
    input,
    async (data, context) => {
      await requireRefund(data);
      const result = await settleRefund({
        refund: { refundId: data.refundId },
        outcome: data.outcome,
        onlyIdle: true,
        ...changeOf(context),
      });
      if (result === "busy") refuse("refund_in_progress");
      if (result === "unanswered") refuse("refund_unanswered");
      if (result === "unchanged" || result === "unknown_refund") refuse("refund_settled");
      return null;
    },
    refundLimit,
  );
}
