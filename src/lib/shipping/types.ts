import type { ParcelSize, ShipmentStatus, ShippingCarrier } from "@/generated/prisma/enums";
import type { WebhookRequest } from "@/lib/payments/types";

// Contract every shipping broker module implements (docs/ARCHITECTURE.md, section 4). The
// customer's shipping price comes from ShippingMethod, never from the broker.

export type PostalAddress = {
  street: string;
  postalCode: string;
  city: string;
  country: "PL";
};

// Size of the largest product, weight of all of them.
export type Parcel = { size: ParcelSize; weightGrams: number };

export type PickupPoint = {
  id: string;
  name: string;
  address: PostalAddress;
  openingHours?: string;
};

// The broker's map for choosing a pickup point, passed from the server to the checkout form.
// Serializable on purpose; the form picks the client component by `kind`.
export type PickupPointMapConfig = { kind: "furgonetka"; apiKey: string; sandbox: boolean };

export type ShippingProviderMethod = {
  carrier: ShippingCarrier;
  needsPickupPoint: boolean;
};

export type CreateShipmentInput = {
  orderId: string;
  orderNumber: number;
  carrier: ShippingCarrier;
  parcel: Parcel;
  receiver: { name: string; email: string; phone: string; address?: PostalAddress };
  pickupPointId?: string;
  // The order number.
  reference: string;
  // Calls with the same key are one attempt and return the same parcel, whatever else changed.
  attemptKey?: string;
};

export type CreatedShipment = {
  externalId: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
};

export type ShipmentTracking = {
  status: ShipmentStatus;
  trackingNumber: string | null;
  trackingUrl: string | null;
};

export type ShippingWebhookResult =
  | { kind: "status"; eventId: string; externalId: string; status: ShipmentStatus }
  | { kind: "ignored" }
  | { kind: "invalid" };

export interface ShippingProvider {
  readonly id: string;
  listMethods(): Promise<readonly ShippingProviderMethod[]>;
  // The shop's own cost at the broker, for the admin panel. null when the broker does not say.
  quote(input: { carrier: ShippingCarrier; parcel: Parcel }): Promise<{ costGross: number } | null>;
  findPickupPoints(input: {
    carrier: ShippingCarrier;
    query: string;
    limit?: number;
  }): Promise<PickupPoint[]>;
  getPickupPoint(input: { carrier: ShippingCarrier; pointId: string }): Promise<PickupPoint | null>;
  // Without an attemptKey, a repeated call for the same order and data returns the same parcel. Errors after which no
  // parcel was ordered are marked with markNotOrdered().
  createShipment(input: CreateShipmentInput): Promise<CreatedShipment>;
  getLabel(input: {
    externalId: string;
  }): Promise<{ contentType: "application/pdf"; data: Uint8Array }>;
  getTracking(input: { externalId: string }): Promise<ShipmentTracking>;
  // Optional: without webhooks a cron job polls getTracking().
  verifyWebhook?(request: WebhookRequest): Promise<ShippingWebhookResult>;
  // Optional: null or missing keeps the checkout on the list search alone.
  pickupPointMap?(): PickupPointMapConfig | null;
  // JSON body of the 200 answer, for brokers that count any other body as a failed delivery.
  readonly webhookAcknowledgement?: Readonly<Record<string, string>>;
}
