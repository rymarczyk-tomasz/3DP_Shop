import { ShippingCarrier } from "@/generated/prisma/enums";
import { withDeadline } from "@/lib/deadline";
import { getShippingProvider } from "@/lib/shipping/registry";
import type {
  PickupPoint,
  PickupPointMapConfig,
  ShippingProvider,
  ShippingProviderMethod,
} from "@/lib/shipping/types";

// What the checkout needs from the shipping broker, also while the broker does not answer or is
// not connected yet. A courier needs only our own price and the customer's address, so it stays on
// sale: the parcel is ordered later. A parcel locker has to be confirmed by the broker, so it
// waits; an unconfirmed point is never accepted.

export type CheckoutShippingMethod = ShippingProviderMethod & { available: boolean };

export type CheckoutShipping = {
  methods: CheckoutShippingMethod[];
  pickupPointMap: PickupPointMapConfig | null;
};

const withoutBroker: CheckoutShippingMethod[] = [
  { carrier: ShippingCarrier.INPOST_LOCKER, needsPickupPoint: true, available: false },
  { carrier: ShippingCarrier.INPOST_COURIER, needsPickupPoint: false, available: true },
  { carrier: ShippingCarrier.DPD, needsPickupPoint: false, available: true },
];

const answerWithinMs = 5_000;

// null when the broker cannot be asked.
async function askBroker<T>(
  what: string,
  ask: (broker: ShippingProvider) => Promise<T>,
): Promise<{ answer: T; broker: ShippingProvider } | null> {
  try {
    const broker = getShippingProvider();
    return { answer: await withDeadline(ask(broker), answerWithinMs), broker };
  } catch (error) {
    // The modules keep the customer's data out of their errors.
    console.error(
      `Checkout without the shipping broker (${what})`,
      error instanceof Error ? error.message : "unknown",
    );
    return null;
  }
}

export async function loadCheckoutShipping(): Promise<CheckoutShipping> {
  const result = await askBroker("methods", (broker) => broker.listMethods());
  if (!result) return { methods: withoutBroker, pickupPointMap: null };
  return {
    methods: result.answer.map((method) => ({ ...method, available: true })),
    pickupPointMap: result.broker.pickupPointMap?.() ?? null,
  };
}

export type PickupPointCheck =
  { kind: "found"; point: PickupPoint } | { kind: "unknown" } | { kind: "unchecked" };

export async function checkPickupPoint(
  carrier: ShippingCarrier,
  pointId: string,
): Promise<PickupPointCheck> {
  const result = await askBroker("pickup point", (broker) =>
    broker.getPickupPoint({ carrier, pointId }),
  );
  if (!result) return { kind: "unchecked" };
  return result.answer ? { kind: "found", point: result.answer } : { kind: "unknown" };
}
