import { describe, expect, it } from "vitest";
import { PaymentMethod } from "@/generated/prisma/enums";
import type { PaymentProvider, RegisterPaymentInput, WebhookRequest } from "@/lib/payments/types";

// Every payment module passes this suite: the mock against itself, a real operator against
// recorded sandbox responses (docs/ARCHITECTURE.md, section 4).
export type PaymentContractHarness = {
  create(): PaymentProvider;
  // The signed notification the operator sends after a payment settles. null when the operator
  // never reports that status (Przelewy24 notifies successful payments only).
  paymentWebhook(input: {
    externalId: string;
    amountGross: number;
    status: "succeeded" | "failed";
  }): WebhookRequest | null;
  // The same request with its signature removed, wherever the operator puts it.
  unsigned(request: WebhookRequest): WebhookRequest;
  // A BLIK code the operator accepts, when the module supports BLIK.
  validBlikCode?: string;
};

export const contractRegistration: RegisterPaymentInput = {
  orderId: "order_contract",
  orderNumber: 1001,
  amountGross: 12_345,
  currency: "PLN",
  method: PaymentMethod.ONLINE,
  customer: { email: "jan.kowalski@example.com", name: "Jan Kowalski" },
  description: "Zamówienie 1001",
  returnUrl: "http://localhost:3000/zamowienie/token",
  notifyUrl: "http://localhost:3000/api/webhooks/payments/contract",
};

function signedSuccess(harness: PaymentContractHarness, amountGross: number): WebhookRequest {
  const request = harness.paymentWebhook({
    externalId: "ext_contract",
    amountGross,
    status: "succeeded",
  });
  if (!request) {
    throw new Error("Every operator reports a successful payment");
  }
  return request;
}

export function describePaymentProviderContract(name: string, harness: PaymentContractHarness) {
  describe(`PaymentProvider contract: ${name}`, () => {
    it("has an id and never claims bank transfers or cash on delivery", () => {
      const provider = harness.create();
      expect(provider.id).toMatch(/^[a-z0-9-]+$/);
      expect(provider.supportedMethods).not.toContain(PaymentMethod.BANK_TRANSFER);
      expect(provider.supportedMethods).not.toContain(PaymentMethod.COD);
    });

    it("registers an online payment with a redirect and a fresh external id each time", async () => {
      const provider = harness.create();
      const first = await provider.registerPayment(contractRegistration);
      const second = await provider.registerPayment(contractRegistration);
      if (first.kind !== "redirect" || second.kind !== "redirect") {
        throw new Error(`Expected two redirects, received ${first.kind} and ${second.kind}`);
      }
      expect(() => new URL(first.redirectUrl)).not.toThrow();
      expect(first.externalId).not.toBe(second.externalId);
    });

    it("never puts the BLIK code into what it returns", async () => {
      const provider = harness.create();
      const { validBlikCode } = harness;
      if (!provider.supportedMethods.includes(PaymentMethod.BLIK) || !validBlikCode) {
        return;
      }
      const result = await provider.registerPayment({
        ...contractRegistration,
        method: PaymentMethod.BLIK,
        blikCode: validBlikCode,
      });
      expect(["pending", "redirect"]).toContain(result.kind);
      expect(JSON.stringify(result)).not.toContain(validBlikCode);
    });

    it.each(["succeeded", "failed"] as const)(
      "reads a signed %s payment webhook",
      async (status) => {
        const provider = harness.create();
        const request = harness.paymentWebhook({
          externalId: "ext_contract",
          amountGross: 12_345,
          status,
        });
        if (!request) {
          return;
        }
        const result = await provider.verifyWebhook(request);
        expect(result).toMatchObject({
          kind: "payment",
          externalId: "ext_contract",
          amountGross: 12_345,
          currency: "PLN",
          status,
        });
        expect(result.kind === "payment" && result.eventId.length > 0).toBe(true);
      },
    );

    it("rejects a webhook whose body was changed after signing", async () => {
      const provider = harness.create();
      const request = signedSuccess(harness, 100);
      const rawBody = request.rawBody.replace("100", "1");
      expect(rawBody).not.toBe(request.rawBody);
      await expect(provider.verifyWebhook({ ...request, rawBody })).resolves.toEqual({
        kind: "invalid",
      });
    });

    it("rejects a webhook without a signature", async () => {
      const provider = harness.create();
      const request = harness.unsigned(signedSuccess(harness, 100));
      await expect(provider.verifyWebhook(request)).resolves.toEqual({ kind: "invalid" });
    });

    it("reports a payment nobody has paid as not paid, when it can be asked", async () => {
      const provider = harness.create();
      if (!provider.getPaymentStatus) {
        return;
      }
      const registered = await provider.registerPayment(contractRegistration);
      if (registered.kind === "failed") {
        throw new Error("Expected a registered payment");
      }
      await expect(provider.getPaymentStatus(registered.externalId)).resolves.toEqual({
        kind: "not_paid",
      });
    });

    it("uses the refund id as the idempotency key", async () => {
      const provider = harness.create();
      const input = { paymentExternalId: "ext_contract", refundId: "refund_1", amountGross: 500 };
      const first = await provider.refund(input);
      const second = await provider.refund(input);
      expect(["pending", "succeeded", "failed"]).toContain(first.status);
      expect(second.externalRefundId).toBe(first.externalRefundId);
    });
  });
}
