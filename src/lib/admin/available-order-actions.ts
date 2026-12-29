import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import type { ShippingBlock } from "@/lib/orders/refund-state";
import { canTransition, correctableStatuses, transferStatuses } from "@/lib/orders/status";
import type { AdminOrderActions } from "@/lib/types/admin-orders";

type OrderState = {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  // Amount of the bank transfer the shop waits for; null without one.
  transferGross: number | null;
  anonymized: boolean;
  // Refunds that stop the parcel (src/lib/orders/refund-state.ts).
  shippingBlock: ShippingBlock | null;
  shipment: { provider: string; externalId: string | null } | null;
};

// A parcel is being packed, or left not long ago.
export const packedStatuses: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.IN_PROGRESS,
  OrderStatus.SHIPPED,
];

// Which buttons the panel shows. The server checks every action again under a lock.
export function availableOrderActions(
  { status, paymentMethod, transferGross, anonymized, shippingBlock, shipment }: OrderState,
  { mockSwitch }: { mockSwitch: boolean },
): AdminOrderActions {
  const canBecome = (to: OrderStatus) => canTransition(status, to, "admin");
  const maySend = canBecome(OrderStatus.SHIPPED) && shipment === null && !anonymized;
  return {
    startProgress: canBecome(OrderStatus.IN_PROGRESS) && shippingBlock !== "nothing_left",
    ship: maySend && shippingBlock === null,
    shipWaitsForRefund: maySend && shippingBlock === "refund_pending",
    deliver: canBecome(OrderStatus.DELIVERED),
    cancel: canBecome(OrderStatus.CANCELLED),
    confirmTransferGross:
      paymentMethod === PaymentMethod.BANK_TRANSFER && transferStatuses.includes(status)
        ? transferGross
        : null,
    downloadLabel: hasBrokerLabel(shipment),
    writeToCustomer: !anonymized,
    correct: correctableStatuses.includes(status) && shipment === null && !anonymized,
    packingSlip: packedStatuses.includes(status) && !anonymized && shippingBlock !== "nothing_left",
    switchMockShipment: mockSwitch && shipment?.provider === "mock",
  };
}

// A shipment typed in by hand has no label at the broker.
export function hasBrokerLabel(
  shipment: { provider: string; externalId: string | null } | null,
): shipment is { provider: string; externalId: string } {
  return shipment !== null && shipment.provider !== "manual" && shipment.externalId !== null;
}
