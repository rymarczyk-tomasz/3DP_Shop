import type { ShippingCarrier } from "@/generated/prisma/enums";
import { loadCartView } from "@/lib/cart/cart-view";
import { db } from "@/lib/db";
import { currentLegalVersions, type AcceptedVersions } from "@/lib/legal/store";
import type { CheckoutPaymentMethod } from "@/lib/payments/payment-methods";
import { getUsablePaymentMethods } from "@/lib/payments/payment-methods-store";
import { getShippingProvider } from "@/lib/shipping/registry";
import type { PickupPointMapConfig } from "@/lib/shipping/types";
import type { CartTotals } from "@/lib/types/cart";

export type ShippingOption = {
  carrier: ShippingCarrier;
  name: string;
  description: string | null;
  // What the customer pays: 0 above the free shipping threshold or with a free shipping code.
  priceGross: number;
  needsPickupPoint: boolean;
};

export type CheckoutView = {
  totals: CartTotals;
  shippingOptions: ShippingOption[];
  paymentMethods: CheckoutPaymentMethod[];
  // The broker's map next to the list search, or null for the list alone.
  pickupPointMap: PickupPointMapConfig | null;
  legalVersions: AcceptedVersions;
};

// Methods active in the panel and handled by the shipping broker (docs/ARCHITECTURE.md,
// section 4). Prices are shown here; createOrder computes them again.
export async function loadCheckoutView(cartId: string | null): Promise<CheckoutView> {
  const shipping = getShippingProvider();
  const [{ totals }, methods, supported, paymentMethods, legalVersions] = await Promise.all([
    loadCartView(cartId),
    db.shippingMethod.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    shipping.listMethods(),
    getUsablePaymentMethods(),
    currentLegalVersions(),
  ]);

  const freeShipping = totals.freeShippingByCode || totals.freeShipping?.qualifies === true;
  const shippingOptions = methods.flatMap((method) => {
    const provider = supported.find((candidate) => candidate.carrier === method.carrier);
    return provider
      ? [
          {
            carrier: method.carrier,
            name: method.name,
            description: method.description,
            priceGross: freeShipping ? 0 : method.priceGross,
            needsPickupPoint: provider.needsPickupPoint,
          },
        ]
      : [];
  });

  return {
    totals,
    shippingOptions,
    paymentMethods,
    pickupPointMap: shipping.pickupPointMap?.() ?? null,
    legalVersions,
  };
}
