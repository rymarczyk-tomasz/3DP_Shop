import { configuredShippingProviderId } from "@/lib/shipping/registry";

// Switching the status of a mock parcel from the admin panel, for local work without a broker.
// Stricter than areMockProvidersAllowed(): a production build never has it, not even in e2e.
export function isMockShipmentSwitchEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.NODE_ENV === "development" && configuredShippingProviderId(env) === "mock";
}
