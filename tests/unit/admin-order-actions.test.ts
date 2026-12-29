import { render } from "@react-email/render";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { orderEventLabel } from "@/content/pl/admin-orders";
import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { availableOrderActions } from "@/lib/admin/available-order-actions";
import {
  CustomerMessageEmail,
  OrderCancelledEmail,
  OrderInProgressEmail,
  type OrderEmailData,
} from "@/lib/email/order-emails";
import type { ShippingBlock } from "@/lib/orders/refund-state";
import { isMockShipmentSwitchEnabled } from "@/lib/shipping/mock-switch";
import type { AdminOrderActions } from "@/lib/types/admin-orders";

const base = {
  status: OrderStatus.PAID as OrderStatus,
  paymentMethod: PaymentMethod.ONLINE as PaymentMethod,
  transferGross: null as number | null,
  anonymized: false,
  shippingBlock: null as ShippingBlock | null,
  shipment: null as { provider: string; externalId: string | null } | null,
};

const offered = (state: Partial<typeof base>, mockSwitch = false) =>
  Object.entries(availableOrderActions({ ...base, ...state }, { mockSwitch }))
    .filter(([, value]) => value !== false && value !== null)
    .map(([name]) => name as keyof AdminOrderActions)
    .sort();

describe("availableOrderActions", () => {
  it("follows the status map, and SHIPPED comes only from a shipment", () => {
    const expected: Record<OrderStatus, (keyof AdminOrderActions)[]> = {
      NEW: ["cancel", "correct", "writeToCustomer"],
      AWAITING_PAYMENT: ["cancel", "correct", "writeToCustomer"],
      PAID: ["correct", "packingSlip", "ship", "startProgress", "writeToCustomer"],
      IN_PROGRESS: ["correct", "packingSlip", "ship", "writeToCustomer"],
      SHIPPED: ["deliver", "packingSlip", "writeToCustomer"],
      DELIVERED: ["writeToCustomer"],
      CANCELLED: ["writeToCustomer"],
      REFUNDED: ["writeToCustomer"],
    };
    for (const status of Object.values(OrderStatus)) {
      expect(offered({ status }), status).toEqual(expected[status]);
    }
  });

  it("sends nothing while a refund of some pieces is open, or after a full one", () => {
    expect(offered({ shippingBlock: "refund_pending" })).toEqual([
      "correct",
      "packingSlip",
      "shipWaitsForRefund",
      "startProgress",
      "writeToCustomer",
    ]);
    expect(offered({ shippingBlock: "nothing_left" })).toEqual([
      "correct",
      "packingSlip",
      "writeToCustomer",
    ]);
  });

  it("offers a correction only until there is a parcel", () => {
    const shipment = { provider: "mock", externalId: "x" };
    expect(offered({ shipment })).not.toContain("correct");
  });

  it("offers to confirm the full transfer while it is awaited or came too late", () => {
    const transfer = { paymentMethod: PaymentMethod.BANK_TRANSFER, transferGross: 12_345 };
    for (const status of Object.values(OrderStatus)) {
      const actions = availableOrderActions(
        { ...base, ...transfer, status },
        { mockSwitch: false },
      );
      const open = status === "AWAITING_PAYMENT" || status === "CANCELLED";
      expect(actions.confirmTransferGross, status).toBe(open ? 12_345 : null);
    }
    // An online order is confirmed by the operator only.
    expect(offered({ status: "AWAITING_PAYMENT", transferGross: 100 })).not.toContain(
      "confirmTransferGross",
    );
  });

  it("offers a label only for a parcel of a broker", () => {
    const status = OrderStatus.SHIPPED;
    expect(offered({ status, shipment: { provider: "mock", externalId: "x" } })).toContain(
      "downloadLabel",
    );
    for (const shipment of [
      { provider: "manual", externalId: null },
      { provider: "furgonetka", externalId: null },
    ]) {
      expect(offered({ status, shipment })).not.toContain("downloadLabel");
    }
  });

  it("offers neither a message nor a parcel once the customer's data is gone", () => {
    expect(offered({ anonymized: true })).toEqual(["startProgress"]);
  });

  it("switches only mock parcels, and only when the switch is on", () => {
    const state = {
      status: OrderStatus.SHIPPED,
      shipment: { provider: "mock", externalId: "x" },
    };
    expect(offered(state, true)).toContain("switchMockShipment");
    expect(offered(state, false)).not.toContain("switchMockShipment");
    expect(
      offered({ ...state, shipment: { provider: "furgonetka", externalId: "x" } }, true),
    ).not.toContain("switchMockShipment");
  });
});

describe("isMockShipmentSwitchEnabled", () => {
  it("needs development and the mock broker, whatever else is set", () => {
    const on = { NODE_ENV: "development", SHIPPING_PROVIDER: "mock" };
    expect(isMockShipmentSwitchEnabled(on)).toBe(true);
    expect(isMockShipmentSwitchEnabled({ ...on, SHIPPING_PROVIDER: "furgonetka" })).toBe(false);
    expect(
      isMockShipmentSwitchEnabled({ ...on, NODE_ENV: "production", E2E_MOCK_PROVIDERS: "1" }),
    ).toBe(false);
  });
});

const order: OrderEmailData = {
  number: 1042,
  customerName: "Jan Testowy",
  items: [],
  itemsGross: 5000,
  discounts: [],
  shippingName: "InPost Paczkomat",
  shippingGross: 0,
  deliveryTo: null,
  totalGross: 5000,
  estimatedDispatchDays: 7,
  paymentMethod: PaymentMethod.BANK_TRANSFER,
  paymentDeadlineAt: null,
  bankTransfer: null,
  orderUrl: "https://3dp.example/zamowienie/token",
  withdrawalUrl: "https://3dp.example/odstap-od-umowy",
};

describe("e-mails of the order actions", () => {
  it("does not say why an order was cancelled", async () => {
    const text = await render(createElement(OrderCancelledEmail, { order }), { plainText: true });
    expect(text).toMatch(/zostało anulowane/i);
    expect(text).not.toMatch(/termin|nie otrzymaliśmy/i);
  });

  it("tells a waiting customer that the work has started", async () => {
    const text = await render(createElement(OrderInProgressEmail, { order }), { plainText: true });
    expect(text).toMatch(/1042 jest w realizacji/i);
    expect(text).toContain("7 dni");
  });

  it("keeps the lines of a message and escapes its markup", async () => {
    const message = "Dzień dobry,\nkolor <b>czarny</b>?\n\nPozdrawiam";
    const html = await render(
      createElement(CustomerMessageEmail, { heading: "Wiadomość", message }),
    );
    expect(html).toContain("&lt;b&gt;czarny&lt;/b&gt;");
    expect(html).toMatch(/Dzień dobry,<br\s*\/?>/);
    expect(html).not.toContain("Zobacz zamówienie");
  });
});

describe("orderEventLabel", () => {
  it("names the events of the order actions", () => {
    for (const type of ["MESSAGE_SENT", "MESSAGE_FAILED", "EMAIL_RESENT", "STATUS_CANCELLED"]) {
      expect(orderEventLabel(type)).not.toBe(type);
    }
  });
});
