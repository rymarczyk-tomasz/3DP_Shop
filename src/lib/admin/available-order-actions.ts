import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { canTransition, transferStatuses } from "@/lib/orders/status";
import type { AdminOrderActions } from "@/lib/types/admin-orders";

type OrderState = {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  // Amount of the bank transfer the shop waits for; null without one.
  transferGross: number | null;
  anonymized: boolean;
  // Every piece is refunded, or a refund of it is on its way.
  nothingToShip: boolean;
  shipment: { provider: string; externalId: string | null } | null;
};

// Which buttons the panel shows. The server checks every action again under a lock.
export function availableOrderActions(
  { status, paymentMethod, transferGross, anonymized, nothingToShip, shipment }: OrderState,
  { mockSwitch }: { mockSwitch: boolean },
): AdminOrderActions {
  const canBecome = (to: OrderStatus) => canTransition(status, to, "admin");
  return {
    startProgress: canBecome(OrderStatus.IN_PROGRESS) && !nothingToShip,
    ship: canBecome(OrderStatus.SHIPPED) && shipment === null && !anonymized && !nothingToShip,
    deliver: canBecome(OrderStatus.DELIVERED),
    cancel: canBecome(OrderStatus.CANCELLED),
    confirmTransferGross:
      paymentMethod === PaymentMethod.BANK_TRANSFER && transferStatuses.includes(status)
        ? transferGross
        : null,
    downloadLabel: hasBrokerLabel(shipment),
    writeToCustomer: !anonymized,
    switchMockShipment: mockSwitch && shipment?.provider === "mock",
  };
}

// A shipment typed in by hand has no label at the broker.
export function hasBrokerLabel(
  shipment: { provider: string; externalId: string | null } | null,
): shipment is { provider: string; externalId: string } {
  return shipment !== null && shipment.provider !== "manual" && shipment.externalId !== null;
}
