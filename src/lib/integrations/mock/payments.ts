import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PaymentMethod } from "@/generated/prisma/enums";
import {
  isMockSignatureValid,
  mockSignatureHeader,
  signMockJson,
  signMockPayload,
} from "@/lib/integrations/mock/signature";
import type {
  PaymentProvider,
  PaymentWebhookResult,
  RegisterPaymentInput,
  RegisterPaymentResult,
} from "@/lib/payments/types";

// The one BLIK code the mock accepts (docs/ARCHITECTURE.md, section 4).
export const mockBlikSuccessCode = "777123";

export const mockPaymentWebhookSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("payment"),
    eventId: z.string().min(1).max(100),
    externalId: z.string().min(1).max(100),
    status: z.enum(["succeeded", "failed"]),
    amountGross: z.number().int().nonnegative(),
    currency: z.string().length(3),
  }),
  z.object({
    kind: z.literal("refund"),
    eventId: z.string().min(1).max(100),
    externalRefundId: z.string().min(1).max(100),
    status: z.enum(["succeeded", "failed"]),
  }),
]);

export type MockPaymentWebhook = z.infer<typeof mockPaymentWebhookSchema>;

// Fields the simulation page needs. Signed, so the page never sends a webhook to an address
// or with an amount the shop did not put there.
export const mockCheckoutSchema = z.object({
  externalId: z.string().min(1),
  amountGross: z.coerce.number().int().nonnegative(),
  orderNumber: z.coerce.number().int().positive(),
  returnUrl: z.url(),
  notifyUrl: z.url(),
});

export type MockCheckout = z.infer<typeof mockCheckoutSchema>;

export function mockCheckoutPayload(checkout: MockCheckout): string {
  const { externalId, amountGross, orderNumber, returnUrl, notifyUrl } = checkout;
  return JSON.stringify([externalId, amountGross, orderNumber, returnUrl, notifyUrl]);
}

export type MockPaymentOptions = {
  secret: string;
  // Where registerPayment() sends the customer: the simulation page under /dev.
  simulationUrl: string;
  // Delay before the mock "bank" confirms a BLIK payment. null turns it off, as in tests.
  blikConfirmDelayMs: number | null;
};

function sendLater(url: string, event: MockPaymentWebhook, secret: string, delayMs: number) {
  const timer = setTimeout(() => {
    const { body, headers } = signMockJson(event, secret);
    fetch(url, { method: "POST", body, headers, signal: AbortSignal.timeout(5_000) }).catch(
      (error: unknown) => {
        console.error("Mock BLIK webhook failed", error instanceof Error ? error.message : error);
      },
    );
  }, delayMs);
  timer.unref?.();
}

export function createMockPaymentProvider(options: MockPaymentOptions): PaymentProvider {
  const { secret } = options;

  return {
    id: "mock",
    supportedMethods: [PaymentMethod.ONLINE, PaymentMethod.BLIK],

    async registerPayment(input: RegisterPaymentInput): Promise<RegisterPaymentResult> {
      const externalId = `mock_${randomUUID()}`;

      if (input.method === PaymentMethod.BLIK) {
        if (input.blikCode !== mockBlikSuccessCode) {
          return { kind: "failed", reason: "invalid_blik" };
        }
        if (options.blikConfirmDelayMs !== null) {
          sendLater(
            input.notifyUrl,
            {
              kind: "payment",
              eventId: `${externalId}:succeeded`,
              externalId,
              status: "succeeded",
              amountGross: input.amountGross,
              currency: input.currency,
            },
            secret,
            options.blikConfirmDelayMs,
          );
        }
        return { kind: "pending", externalId };
      }

      const checkout: MockCheckout = {
        externalId,
        amountGross: input.amountGross,
        orderNumber: input.orderNumber,
        returnUrl: input.returnUrl,
        notifyUrl: input.notifyUrl,
      };
      const url = new URL(`${options.simulationUrl}/${encodeURIComponent(externalId)}`);
      url.searchParams.set("amountGross", String(checkout.amountGross));
      url.searchParams.set("orderNumber", String(checkout.orderNumber));
      url.searchParams.set("returnUrl", checkout.returnUrl);
      url.searchParams.set("notifyUrl", checkout.notifyUrl);
      url.searchParams.set("sig", signMockPayload(mockCheckoutPayload(checkout), secret));
      return { kind: "redirect", externalId, redirectUrl: url.toString() };
    },

    async verifyWebhook({ headers, rawBody }): Promise<PaymentWebhookResult> {
      if (!isMockSignatureValid(rawBody, headers.get(mockSignatureHeader), secret)) {
        return { kind: "invalid" };
      }
      let json: unknown;
      try {
        json = JSON.parse(rawBody);
      } catch {
        return { kind: "invalid" };
      }
      const parsed = mockPaymentWebhookSchema.safeParse(json);
      return parsed.success ? parsed.data : { kind: "ignored" };
    },

    async refund(input) {
      return { externalRefundId: `mock_refund_${input.refundId}`, status: "succeeded" };
    },
  };
}
