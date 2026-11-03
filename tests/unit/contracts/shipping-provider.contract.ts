import { describe, expect, it } from "vitest";
import { ParcelSize, ShipmentStatus, ShippingCarrier } from "@/generated/prisma/enums";
import type { WebhookRequest } from "@/lib/payments/types";
import type { CreateShipmentInput, ShippingProvider } from "@/lib/shipping/types";

// Every shipping module passes this suite: the mock against itself, a real broker against
// recorded sandbox responses (docs/ARCHITECTURE.md, section 4).
export type ShippingContractHarness = {
  create(): ShippingProvider;
  // A query that finds at least one locker.
  pickupPointQuery: string;
  // The signed status notification, when the module supports webhooks.
  statusWebhook?(input: { externalId: string; status: ShipmentStatus }): WebhookRequest;
  // The same notification changed by someone without the key. Defaults to swapping the status.
  tamperWebhook?(request: WebhookRequest): WebhookRequest;
};

const shipment: CreateShipmentInput = {
  orderId: "order_contract",
  orderNumber: 1001,
  carrier: ShippingCarrier.INPOST_COURIER,
  parcel: { size: ParcelSize.A, weightGrams: 300 },
  receiver: {
    name: "Jan Kowalski",
    email: "jan.kowalski@example.com",
    phone: "600100200",
    address: { street: "Testowa 1", postalCode: "00-001", city: "Warszawa", country: "PL" },
  },
  reference: "1001",
};

export function describeShippingProviderContract(name: string, harness: ShippingContractHarness) {
  describe(`ShippingProvider contract: ${name}`, () => {
    it("lists only known carriers, with the locker needing a pickup point", async () => {
      const methods = await harness.create().listMethods();
      expect(methods.length).toBeGreaterThan(0);
      for (const method of methods) {
        expect(Object.values(ShippingCarrier)).toContain(method.carrier);
        expect(method.needsPickupPoint).toBe(method.carrier === ShippingCarrier.INPOST_LOCKER);
      }
    });

    it("quotes a whole number of grosze or nothing", async () => {
      const quote = await harness
        .create()
        .quote({ carrier: ShippingCarrier.INPOST_LOCKER, parcel: shipment.parcel });
      expect(quote === null || Number.isSafeInteger(quote.costGross)).toBe(true);
    });

    it("finds pickup points within the limit and reads each one back by id", async () => {
      const provider = harness.create();
      const points = await provider.findPickupPoints({
        carrier: ShippingCarrier.INPOST_LOCKER,
        query: harness.pickupPointQuery,
        limit: 2,
      });
      expect(points.length).toBeGreaterThan(0);
      expect(points.length).toBeLessThanOrEqual(2);
      for (const point of points) {
        await expect(
          provider.getPickupPoint({ carrier: ShippingCarrier.INPOST_LOCKER, pointId: point.id }),
        ).resolves.toEqual(point);
      }
    });

    it("returns null for an unknown pickup point", async () => {
      await expect(
        harness
          .create()
          .getPickupPoint({ carrier: ShippingCarrier.INPOST_LOCKER, pointId: "DOES-NOT-EXIST" }),
      ).resolves.toBeNull();
    });

    it("creates one shipment per reference, however often it is asked", async () => {
      const provider = harness.create();
      const first = await provider.createShipment(shipment);
      const second = await provider.createShipment(shipment);
      expect(first.externalId).not.toBe("");
      expect(second.externalId).toBe(first.externalId);
    });

    it("returns the label as a PDF and a known tracking status", async () => {
      const provider = harness.create();
      const { externalId } = await provider.createShipment(shipment);
      const label = await provider.getLabel({ externalId });
      expect(label.contentType).toBe("application/pdf");
      expect(new TextDecoder().decode(label.data.slice(0, 5))).toBe("%PDF-");
      const tracking = await provider.getTracking({ externalId });
      expect(Object.values(ShipmentStatus)).toContain(tracking.status);
    });

    it("reads a signed status webhook and rejects a changed one", async () => {
      const provider = harness.create();
      const { statusWebhook } = harness;
      if (!provider.verifyWebhook || !statusWebhook) {
        return;
      }
      const request = statusWebhook({
        externalId: "ext_contract",
        status: ShipmentStatus.DELIVERED,
      });
      await expect(provider.verifyWebhook(request)).resolves.toMatchObject({
        kind: "status",
        externalId: "ext_contract",
        status: ShipmentStatus.DELIVERED,
      });
      const tampered = harness.tamperWebhook
        ? harness.tamperWebhook(request)
        : { ...request, rawBody: request.rawBody.replaceAll("DELIVERED", "RETURNED") };
      await expect(provider.verifyWebhook(tampered)).resolves.toEqual({ kind: "invalid" });
    });
  });
}
