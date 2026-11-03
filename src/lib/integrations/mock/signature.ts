import { createHmac } from "node:crypto";
import { safeEqual } from "@/lib/crypto";

export const mockSignatureHeader = "x-mock-signature";

export function signMockPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function isMockSignatureValid(
  payload: string,
  signature: string | null,
  secret: string,
): boolean {
  return signature !== null && safeEqual(signMockPayload(payload, secret), signature);
}

// A signed JSON request, as the mock operator would send it.
export function signMockJson(
  event: unknown,
  secret: string,
): { body: string; headers: Record<string, string> } {
  const body = JSON.stringify(event);
  return {
    body,
    headers: {
      "content-type": "application/json",
      [mockSignatureHeader]: signMockPayload(body, secret),
    },
  };
}
