import { PaymentMethod, type ShippingCarrier } from "@/generated/prisma/enums";
import { loadCartView } from "@/lib/cart/cart-view";
import { db } from "@/lib/db";
import { getPaymentProvider } from "@/lib/payments/registry";
import { getShippingProvider } from "@/lib/shipping/registry";
import type { PickupPointMapConfig } from "@/lib/shipping/types";
import type { CartTotals } from "@/lib/types/cart";

export type CheckoutPaymentMethod = "BLIK" | "ONLINE" | "BANK_TRANSFER";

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
};

// Methods active in the panel and handled by the shipping broker (docs/ARCHITECTURE.md,
// section 4). Prices are shown here; createOrder computes them again.
export async function loadCheckoutView(cartId: string | null): Promise<CheckoutView> {
  const shipping = getShippingProvider();
  const [{ totals }, methods, supported] = await Promise.all([
    loadCartView(cartId),
    db.shippingMethod.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    shipping.listMethods(),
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

  const operator = getPaymentProvider().supportedMethods;
  const paymentMethods: CheckoutPaymentMethod[] = [
    ...(operator.includes(PaymentMethod.BLIK) ? (["BLIK"] as const) : []),
    ...(operator.includes(PaymentMethod.ONLINE) ? (["ONLINE"] as const) : []),
    "BANK_TRANSFER",
  ];

  return {
    totals,
    shippingOptions,
    paymentMethods,
    pickupPointMap: shipping.pickupPointMap?.() ?? null,
  };
}
