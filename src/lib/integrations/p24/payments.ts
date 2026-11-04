import { randomBytes } from "node:crypto";
import { z } from "zod";
import { PaymentMethod } from "@/generated/prisma/enums";
import { P24ApiError, type P24Client } from "@/lib/integrations/p24/client";
import { p24ProviderId, type P24Config } from "@/lib/integrations/p24/config";
import {
  isSignEqual,
  notificationSign,
  refundNotificationSign,
  registerSign,
  verifySign,
} from "@/lib/integrations/p24/sign";
import type {
  PaymentProvider,
  PaymentWebhookResult,
  RefundInput,
  RefundResult,
  RegisterPaymentInput,
  RegisterPaymentResult,
} from "@/lib/payments/types";

// Przelewy24 REST API (docs/PRZELEWY24.md, docs/ARCHITECTURE.md section 4). Online payments
// only: the customer pays on the P24 page, where BLIK is offered too. BLIK with the code typed
// in the shop (level 0) waits for P24 to confirm the service on the account.

// Minutes P24 keeps the payment page open; it matches the online payment deadline. A payment
// after it still goes through the late payment path of markOrderPaid().
export const p24TimeLimitMinutes = 30;

// P24 limits (REST docs): refundsUuid up to 35 characters, requestId up to 45, the refund title
// up to 35.
const refundsUuidMaxLength = 35;
const refundTitleMaxLength = 35;

const registerResponseSchema = z.object({ data: z.object({ token: z.string().min(1) }) });

const verifyResponseSchema = z.object({ data: z.object({ status: z.string() }) });

const transactionSchema = z.object({
  data: z.object({
    orderId: z.number().int().positive(),
    sessionId: z.string(),
    // 0 no payment, 1 advance payment, 2 paid, 3 returned.
    status: z.number().int(),
    amount: z.number().int(),
    currency: z.string(),
  }),
});

const refundsInfoSchema = z.object({
  data: z.object({
    refunds: z
      .array(
        z.object({
          requestId: z.string().nullish(),
          // 1 completed, 2 pending, 3 awaiting P24 approval, 4 rejected.
          status: z.number().int(),
        }),
      )
      .nullish(),
  }),
});

const refundItemResultSchema = z.object({ status: z.boolean() });

const refundConflictSchema = z.object({ error: z.array(refundItemResultSchema) });

const refundAcceptedSchema = z.object({ data: z.array(refundItemResultSchema) });

export const p24NotificationSchema = z.object({
  merchantId: z.number().int(),
  posId: z.number().int(),
  sessionId: z.string().min(1).max(100),
  amount: z.number().int().nonnegative(),
  originAmount: z.number().int().nonnegative(),
  currency: z.string().length(3),
  orderId: z.number().int().positive(),
  methodId: z.number().int(),
  statement: z.string(),
  sign: z.string().min(1),
});

export type P24Notification = z.infer<typeof p24NotificationSchema>;

export const p24RefundNotificationSchema = z.object({
  orderId: z.number().int().positive(),
  sessionId: z.string().min(1),
  merchantId: z.number().int(),
  requestId: z.string().min(1),
  refundsUuid: z.string().min(1),
  amount: z.number().int().nonnegative(),
  currency: z.string().length(3),
  timestamp: z.number().int().optional(),
  // 0 completed, 1 rejected.
  status: z.union([z.literal(0), z.literal(1)]),
  sign: z.string().min(1),
});

export type P24RefundNotification = z.infer<typeof p24RefundNotificationSchema>;

export type P24PaymentOptions = {
  config: P24Config;
  client: P24Client;
  // Where P24 sends refund results; payment notifications use RegisterPaymentInput.notifyUrl.
  refundNotifyUrl: string;
};

// Our session id: the order number for people reading the P24 panel, then a random part so a
// retried payment never reuses an id. No personal data.
export function newP24SessionId(orderNumber: number): string {
  return `${orderNumber}-${randomBytes(12).toString("base64url")}`;
}

function orderNumberOf(sessionId: string): string | null {
  return /^(\d+)-/.exec(sessionId)?.[1] ?? null;
}

export function refundTitle(sessionId: string): string {
  const number = orderNumberOf(sessionId);
  return (number ? `Zwrot zamówienia ${number}` : "Zwrot zamówienia").slice(
    0,
    refundTitleMaxLength,
  );
}

function refundStatusOf(p24Status: number): RefundResult["status"] {
  if (p24Status === 1) return "succeeded";
  if (p24Status === 4) return "failed";
  return "pending";
}

function parseJson(rawBody: string): unknown {
  try {
    return JSON.parse(rawBody) as unknown;
  } catch {
    return null;
  }
}

export function createP24PaymentProvider({
  config,
  client,
  refundNotifyUrl,
}: P24PaymentOptions): PaymentProvider {
  async function confirmTransaction(notification: P24Notification): Promise<void> {
    const { sessionId, orderId, amount, currency } = notification;
    const response = await client.json("PUT", "/transaction/verify", {
      merchantId: config.merchantId,
      posId: config.posId,
      sessionId,
      amount,
      currency,
      orderId,
      sign: verifySign({ sessionId, orderId, amount, currency }, config.crc),
    });
    const parsed = verifyResponseSchema.safeParse(response);
    if (!parsed.success || parsed.data.data.status !== "success") {
      throw new Error("Przelewy24 transaction/verify did not confirm the transaction");
    }
  }

  async function readPaymentNotification(json: unknown): Promise<PaymentWebhookResult> {
    const parsed = p24NotificationSchema.safeParse(json);
    if (!parsed.success) {
      return { kind: "invalid" };
    }
    const notification = parsed.data;
    if (notification.merchantId !== config.merchantId || notification.posId !== config.posId) {
      return { kind: "invalid" };
    }
    if (!isSignEqual(notification.sign, notificationSign(notification, config.crc))) {
      return { kind: "invalid" };
    }
    // Without verify the money never reaches the shop's account. A failure throws, the route
    // answers 500, and P24 sends the notification again (after 3, 5, 15 ... 450 minutes).
    await confirmTransaction(notification);
    return {
      kind: "payment",
      eventId: `payment:${notification.orderId}`,
      externalId: notification.sessionId,
      status: "succeeded",
      amountGross: notification.amount,
      currency: notification.currency,
    };
  }

  function readRefundNotification(json: unknown): PaymentWebhookResult {
    const parsed = p24RefundNotificationSchema.safeParse(json);
    if (!parsed.success || parsed.data.merchantId !== config.merchantId) {
      return { kind: "invalid" };
    }
    const notification = parsed.data;
    if (!isSignEqual(notification.sign, refundNotificationSign(notification, config.crc))) {
      return { kind: "invalid" };
    }
    return {
      kind: "refund",
      eventId: `refund:${notification.requestId}:${notification.status}`,
      externalRefundId: notification.requestId,
      status: notification.status === 0 ? "succeeded" : "failed",
    };
  }

  async function findTransaction(sessionId: string) {
    const response = await client.json(
      "GET",
      `/transaction/by/sessionId/${encodeURIComponent(sessionId)}`,
    );
    return transactionSchema.parse(response).data;
  }

  async function findRefundStatus(orderId: number, requestId: string): Promise<number | null> {
    let response: unknown;
    try {
      response = await client.json("GET", `/refund/by/orderId/${orderId}`);
    } catch (error) {
      // 404: the transaction has no refunds yet.
      if (error instanceof P24ApiError && error.status === 404) return null;
      throw error;
    }
    const refunds = refundsInfoSchema.parse(response).data.refunds ?? [];
    return refunds.find((refund) => refund.requestId === requestId)?.status ?? null;
  }

  return {
    id: p24ProviderId,
    supportedMethods: [PaymentMethod.ONLINE],

    async registerPayment(input: RegisterPaymentInput): Promise<RegisterPaymentResult> {
      if (input.method !== PaymentMethod.ONLINE) {
        return { kind: "failed", reason: "provider_error" };
      }
      const sessionId = newP24SessionId(input.orderNumber);
      const { amountGross: amount, currency } = input;
      const response = await client.json("POST", "/transaction/register", {
        merchantId: config.merchantId,
        posId: config.posId,
        sessionId,
        amount,
        currency,
        description: input.description,
        // Required by P24. The name is optional there, so it is not sent (docs/SECURITY.md,
        // section 5).
        email: input.customer.email,
        country: "PL",
        language: "pl",
        urlReturn: input.returnUrl,
        urlStatus: input.notifyUrl,
        timeLimit: p24TimeLimitMinutes,
        sign: registerSign(
          { sessionId, merchantId: config.merchantId, amount, currency },
          config.crc,
        ),
      });
      const { token } = registerResponseSchema.parse(response).data;
      return {
        kind: "redirect",
        externalId: sessionId,
        redirectUrl: new URL(`/trnRequest/${encodeURIComponent(token)}`, config.baseUrl).toString(),
      };
    },

    async verifyWebhook({ rawBody }): Promise<PaymentWebhookResult> {
      // P24 signs the body itself (the sign field), not a header.
      const json = parseJson(rawBody);
      if (!json || typeof json !== "object") {
        return { kind: "invalid" };
      }
      return "refundsUuid" in json ? readRefundNotification(json) : readPaymentNotification(json);
    },

    async refund(input: RefundInput): Promise<RefundResult> {
      if (input.refundId.length > refundsUuidMaxLength) {
        throw new Error(`Refund id longer than ${refundsUuidMaxLength} characters`);
      }
      if (!Number.isSafeInteger(input.amountGross) || input.amountGross <= 0) {
        throw new Error("Refund amount must be a positive number of grosze");
      }
      const transaction = await findTransaction(input.paymentExternalId);
      // Our Refund.id is both requestId and refundsUuid. P24 does not document what a repeated
      // requestId does, so an earlier request with it is looked up first and never sent twice.
      const existing = await findRefundStatus(transaction.orderId, input.refundId);
      if (existing !== null) {
        return { externalRefundId: input.refundId, status: refundStatusOf(existing) };
      }

      let response: unknown;
      try {
        response = await client.json("POST", "/transaction/refund", {
          requestId: input.refundId,
          refundsUuid: input.refundId,
          urlStatus: refundNotifyUrl,
          refunds: [
            {
              orderId: transaction.orderId,
              sessionId: transaction.sessionId,
              amount: input.amountGross,
              description: refundTitle(transaction.sessionId),
            },
          ],
        });
      } catch (error) {
        // 409: P24 refused this refund (amount above what is left, wrong transaction status).
        if (error instanceof P24ApiError && error.status === 409) {
          const refused = refundConflictSchema.safeParse(error.body);
          if (refused.success) {
            return { externalRefundId: input.refundId, status: "failed" };
          }
        }
        throw error;
      }
      const accepted = refundAcceptedSchema.parse(response).data;
      // Accepted for processing; the refund notification brings the final result.
      return {
        externalRefundId: input.refundId,
        status: accepted.every((item) => item.status) ? "pending" : "failed",
      };
    },
  };
}
