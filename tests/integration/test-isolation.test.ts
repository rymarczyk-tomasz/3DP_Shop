import { describe, expect, it } from "vitest";
import { configuredPaymentProviderId, getPaymentProviderById } from "@/lib/payments/registry";
import { readFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import { configuredShippingProviderId } from "@/lib/shipping/registry";

// Integration config loads the local .env (dotenv); tests/setup still wins, tests run on the mocks and cannot reach
// a real operator without ALLOW_SANDBOX_TESTS=1.
describe("test isolation from real operators", () => {
  it("runs on the mock providers without operator keys", () => {
    expect(configuredPaymentProviderId()).toBe("mock");
    expect(configuredShippingProviderId()).toBe("mock");
    expect(process.env.P24_API_KEY).toBe("");
    expect(process.env.FURGONETKA_CLIENT_SECRET).toBe("");
    // Without keys the real modules cannot even be built.
    expect(getPaymentProviderById("p24")).toBeNull();
    expect(readFurgonetkaConfig()).toBeNull();
  });

  it.each([
    "https://sandbox.przelewy24.pl/api/v1/testAccess",
    "https://secure.przelewy24.pl/api/v1/testAccess",
    "https://api.sandbox.furgonetka.pl/account",
    new URL("https://api.furgonetka.pl/account"),
  ])("refuses a request to %s", async (url) => {
    await expect(fetch(url)).rejects.toThrow(/ALLOW_SANDBOX_TESTS=1/);
  });
});
