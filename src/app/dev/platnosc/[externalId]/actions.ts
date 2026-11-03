"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { areMockProvidersAllowed, readMockSecret } from "@/lib/integrations/mock-guard";
import { mockCheckoutPayload, mockCheckoutSchema } from "@/lib/integrations/mock/payments";
import { isMockSignatureValid, signMockJson } from "@/lib/integrations/mock/signature";

const outcomeSchema = z.enum(["succeeded", "failed", "wrong_amount"]);

// Sends the webhook the mock operator would send, then returns the customer to the shop.
export async function simulateMockPayment(formData: FormData): Promise<void> {
  if (!areMockProvidersAllowed()) {
    throw new Error("Mock payments are disabled");
  }
  const secret = readMockSecret();
  const checkout = mockCheckoutSchema.parse(Object.fromEntries(formData));
  if (!isMockSignatureValid(mockCheckoutPayload(checkout), String(formData.get("sig")), secret)) {
    throw new Error("Invalid mock checkout signature");
  }
  const outcome = outcomeSchema.parse(formData.get("outcome"));

  const { body, headers } = signMockJson(
    {
      kind: "payment",
      eventId: `${checkout.externalId}:${outcome}`,
      externalId: checkout.externalId,
      status: outcome === "failed" ? "failed" : "succeeded",
      amountGross: outcome === "wrong_amount" ? checkout.amountGross + 1 : checkout.amountGross,
      currency: "PLN",
    },
    secret,
  );
  const response = await fetch(checkout.notifyUrl, {
    method: "POST",
    body,
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Mock webhook answered ${response.status}`);
  }
  redirect(checkout.returnUrl);
}
