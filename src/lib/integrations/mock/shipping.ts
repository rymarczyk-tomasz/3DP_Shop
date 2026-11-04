import { z } from "zod";
import { ParcelSize, ShipmentStatus, ShippingCarrier } from "@/generated/prisma/enums";
import { buildMockLabelPdf } from "@/lib/integrations/mock/label-pdf";
import { isMockSignatureValid, mockSignatureHeader } from "@/lib/integrations/mock/signature";
import type {
  PickupPoint,
  PickupPointMapConfig,
  ShippingProvider,
  ShippingWebhookResult,
} from "@/lib/shipping/types";

// Fictional lockers. The ids follow the InPost pattern, but none of them exists.
export const mockPickupPoints: readonly PickupPoint[] = [
  {
    id: "MCK01A",
    name: "Paczkomat MCK01A",
    address: { street: "Testowa 1", postalCode: "00-001", city: "Warszawa", country: "PL" },
    openingHours: "24/7",
  },
  {
    id: "MCK02A",
    name: "Paczkomat MCK02A",
    address: { street: "Próbna 12", postalCode: "00-950", city: "Warszawa", country: "PL" },
    openingHours: "24/7",
  },
  {
    id: "MCK03K",
    name: "Paczkomat MCK03K",
    address: { street: "Fikcyjna 5", postalCode: "30-001", city: "Kraków", country: "PL" },
    openingHours: "24/7",
  },
  {
    id: "MCK04K",
    name: "Paczkomat MCK04K",
    address: { street: "Wzorcowa 8", postalCode: "31-100", city: "Kraków", country: "PL" },
    openingHours: "6:00–22:00",
  },
  {
    id: "MCK05G",
    name: "Paczkomat MCK05G",
    address: { street: "Pozorna 3", postalCode: "80-001", city: "Gdańsk", country: "PL" },
    openingHours: "24/7",
  },
  {
    id: "MCK06P",
    name: "Paczkomat MCK06P",
    address: { street: "Umowna 21", postalCode: "60-101", city: "Poznań", country: "PL" },
    openingHours: "24/7",
  },
  {
    id: "MCK07W",
    name: "Paczkomat MCK07W",
    address: { street: "Zmyślona 9", postalCode: "50-001", city: "Wrocław", country: "PL" },
    openingHours: "24/7",
  },
  {
    id: "MCK08L",
    name: "Paczkomat MCK08L",
    address: { street: "Przykładowa 14", postalCode: "90-001", city: "Łódź", country: "PL" },
    openingHours: "24/7",
  },
];

// The shop's own cost at the broker, shown only in the admin panel.
const mockCostBySize: Record<ParcelSize, number> = {
  [ParcelSize.A]: 1199,
  [ParcelSize.B]: 1299,
  [ParcelSize.C]: 1499,
};

export const mockShippingWebhookSchema = z.object({
  eventId: z.string().min(1).max(100),
  externalId: z.string().min(1).max(100),
  status: z.enum(ShipmentStatus),
});

export type MockShippingWebhook = z.infer<typeof mockShippingWebhookSchema>;

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .toLowerCase();
}

const externalIdPrefix = "mock_shipment_";

// Playwright points the map script at a stub, so the checkout map is tested without Furgonetka.
export const mockPickupPointMap: PickupPointMapConfig = {
  kind: "furgonetka",
  apiKey: "e2e-mock-map-key",
  sandbox: true,
};

export function createMockShippingProvider(options: {
  secret: string;
  // Only for the e2e suite (E2E_MOCK_PICKUP_MAP=1).
  pickupMap?: boolean;
}): ShippingProvider {
  return {
    id: "mock",

    pickupPointMap: () => (options.pickupMap ? mockPickupPointMap : null),

    async listMethods() {
      return [
        { carrier: ShippingCarrier.INPOST_LOCKER, needsPickupPoint: true },
        { carrier: ShippingCarrier.INPOST_COURIER, needsPickupPoint: false },
        { carrier: ShippingCarrier.DPD, needsPickupPoint: false },
      ];
    },

    async quote({ parcel }) {
      return { costGross: mockCostBySize[parcel.size] };
    },

    async findPickupPoints({ carrier, query, limit = 10 }) {
      if (carrier !== ShippingCarrier.INPOST_LOCKER) {
        return [];
      }
      const words = normalize(query).split(/\s+/).filter(Boolean);
      return mockPickupPoints
        .filter((point) => {
          const haystack = normalize(
            [
              point.id,
              point.name,
              point.address.street,
              point.address.postalCode,
              point.address.city,
            ].join(" "),
          );
          return words.every((word) => haystack.includes(word));
        })
        .slice(0, limit);
    },

    async getPickupPoint({ carrier, pointId }) {
      if (carrier !== ShippingCarrier.INPOST_LOCKER) {
        return null;
      }
      return mockPickupPoints.find((point) => point.id === pointId) ?? null;
    },

    // Derived from the reference, so a repeated call returns the same shipment.
    async createShipment({ reference }) {
      const digits = reference.replace(/\D/g, "").padStart(10, "0");
      return {
        externalId: `${externalIdPrefix}${reference}`,
        trackingNumber: `MOCK${digits}`,
        trackingUrl: null,
      };
    },

    async getLabel({ externalId }) {
      const reference = externalId.startsWith(externalIdPrefix)
        ? externalId.slice(externalIdPrefix.length)
        : externalId;
      return {
        contentType: "application/pdf",
        data: buildMockLabelPdf(["3DP - TEST LABEL", "NOT A REAL SHIPMENT", `Order ${reference}`]),
      };
    },

    // Stateless: status changes arrive through the signed webhook.
    async getTracking({ externalId }) {
      const reference = externalId
        .slice(externalIdPrefix.length)
        .replace(/\D/g, "")
        .padStart(10, "0");
      return {
        status: ShipmentStatus.CREATED,
        trackingNumber: `MOCK${reference}`,
        trackingUrl: null,
      };
    },

    async verifyWebhook({ headers, rawBody }): Promise<ShippingWebhookResult> {
      if (!isMockSignatureValid(rawBody, headers.get(mockSignatureHeader), options.secret)) {
        return { kind: "invalid" };
      }
      let json: unknown;
      try {
        json = JSON.parse(rawBody);
      } catch {
        return { kind: "invalid" };
      }
      const parsed = mockShippingWebhookSchema.safeParse(json);
      return parsed.success ? { kind: "status", ...parsed.data } : { kind: "ignored" };
    },
  };
}
