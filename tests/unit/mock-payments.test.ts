import { describe, expect, it } from "vitest";
import { PaymentMethod } from "@/generated/prisma/enums";
import {
  createMockPaymentProvider,
  mockBlikSuccessCode,
  mockCheckoutPayload,
  mockCheckoutSchema,
} from "@/lib/integrations/mock/payments";
import { isMockSignatureValid, signMockJson } from "@/lib/integrations/mock/signature";
import {
  contractRegistration,
  describePaymentProviderContract,
} from "./contracts/payment-provider.contract";

const secret = "unit-test-mock-secret";
const create = () =>
  createMockPaymentProvider({
    secret,
    simulationUrl: "http://localhost:3000/dev/platnosc",
    blikConfirmDelayMs: null,
  });

describePaymentProviderContract("mock", {
  create,
  validBlikCode: mockBlikSuccessCode,
  unsigned: (request) => ({ ...request, headers: new Headers() }),
  paymentWebhook: ({ externalId, amountGross, status }) => {
    const { body, headers } = signMockJson(
      {
        kind: "payment",
        eventId: `${externalId}:${status}`,
        externalId,
        status,
        amountGross,
        currency: "PLN",
      },
      secret,
    );
    return { headers: new Headers(headers), rawBody: body };
  },
});

async function registerRedirect() {
  const result = await create().registerPayment(contractRegistration);
  if (result.kind !== "redirect") {
    throw new Error(`Expected a redirect, received ${result.kind}`);
  }
  return result;
}

describe("mock PaymentProvider", () => {
  it("accepts only the documented BLIK code", async () => {
    const provider = create();
    const blik = { ...contractRegistration, method: PaymentMethod.BLIK };
    await expect(
      provider.registerPayment({ ...blik, blikCode: mockBlikSuccessCode }),
    ).resolves.toMatchObject({ kind: "pending" });
    await expect(provider.registerPayment({ ...blik, blikCode: "123456" })).resolves.toEqual({
      kind: "failed",
      reason: "invalid_blik",
    });
  });

  it("signs the simulation link, so the page cannot be pointed elsewhere", async () => {
    const result = await registerRedirect();
    const url = new URL(result.redirectUrl);
    expect(url.pathname).toBe(`/dev/platnosc/${result.externalId}`);

    const checkout = mockCheckoutSchema.parse({
      externalId: result.externalId,
      ...Object.fromEntries(url.searchParams),
    });
    expect(checkout.amountGross).toBe(contractRegistration.amountGross);
    const signature = url.searchParams.get("sig");
    expect(isMockSignatureValid(mockCheckoutPayload(checkout), signature, secret)).toBe(true);
    const redirected = mockCheckoutPayload({ ...checkout, notifyUrl: "http://evil.example/" });
    expect(isMockSignatureValid(redirected, signature, secret)).toBe(false);
  });

  it("keeps customer data out of the simulation link", async () => {
    const result = await registerRedirect();
    expect(result.redirectUrl.toLowerCase()).not.toContain("kowalski");
  });

  it("ignores a signed body it does not understand", async () => {
    const { body, headers } = signMockJson({ kind: "something-else" }, secret);
    await expect(
      create().verifyWebhook({ headers: new Headers(headers), rawBody: body }),
    ).resolves.toEqual({ kind: "ignored" });
  });
});
