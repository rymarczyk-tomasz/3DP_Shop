import { describe, expect, it } from "vitest";
import { ParcelSize, ShippingCarrier } from "@/generated/prisma/enums";
import { createMockShippingProvider } from "@/lib/integrations/mock/shipping";
import { signMockJson } from "@/lib/integrations/mock/signature";
import { describeShippingProviderContract } from "./contracts/shipping-provider.contract";

const secret = "unit-test-mock-secret";
const create = () => createMockShippingProvider({ secret });

describeShippingProviderContract("mock", {
  create,
  pickupPointQuery: "warszawa",
  statusWebhook: ({ externalId, status }) => {
    const { body, headers } = signMockJson(
      { eventId: `${externalId}:${status}`, externalId, status },
      secret,
    );
    return { headers: new Headers(headers), rawBody: body };
  },
});

describe("mock ShippingProvider", () => {
  it("finds lockers regardless of Polish characters and case", async () => {
    const points = await create().findPickupPoints({
      carrier: ShippingCarrier.INPOST_LOCKER,
      query: "LODZ",
    });
    expect(points.map((point) => point.address.city)).toEqual(["Łódź"]);
  });

  it("has no pickup points for courier services", async () => {
    await expect(
      create().getPickupPoint({ carrier: ShippingCarrier.DPD, pointId: "MCK01A" }),
    ).resolves.toBeNull();
  });

  it("marks its tracking numbers as test shipments", async () => {
    const shipment = await create().createShipment({
      orderId: "order_1",
      orderNumber: 1042,
      carrier: ShippingCarrier.DPD,
      parcel: { size: ParcelSize.A, weightGrams: 100 },
      receiver: { name: "Jan Kowalski", email: "jan@example.com", phone: "600100200" },
      reference: "1042",
    });
    expect(shipment.trackingNumber).toBe("MOCK0000001042");
  });
});
