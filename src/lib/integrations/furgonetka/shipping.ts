import { createHash } from "node:crypto";
import { z } from "zod";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { type FurgonetkaClient, FurgonetkaApiError } from "@/lib/integrations/furgonetka/client";
import {
  commandUuid,
  FurgonetkaCommandError,
  realSleep,
  runCommand,
  type Sleep,
} from "@/lib/integrations/furgonetka/commands";
import { furgonetkaProviderId } from "@/lib/integrations/furgonetka/config";
import {
  carriersByService,
  type FurgonetkaService,
  isUsableLocker,
  mapTrackingState,
  parcelDimensions,
  pointSchema,
  serviceByCarrier,
  toPickupPoint,
  trackingUrlFor,
} from "@/lib/integrations/furgonetka/mapping";
import {
  furgonetkaWebhookAck,
  furgonetkaWebhookSchema,
  isFurgonetkaWebhookValid,
} from "@/lib/integrations/furgonetka/webhook";
import { markNotOrdered } from "@/lib/shipping/not-ordered";
import type { ShippingSettings } from "@/lib/shipping/settings";
import type {
  CreatedShipment,
  CreateShipmentInput,
  Parcel,
  PickupPointMapConfig,
  ShipmentTracking,
  ShippingProvider,
  ShippingProviderMethod,
} from "@/lib/shipping/types";

// ShippingProvider for Furgonetka (docs/ARCHITECTURE.md, section 4; docs/FURGONETKA.md). The
// module never touches the database: the registry hands it the API client and the settings.

const servicesSchema = z.object({
  services: z.array(z.object({ id: z.number().int(), service: z.string() }).loose()),
});

const pointsSchema = z.object({ points: z.array(z.unknown()).catch([]) });

const priceSchema = z.object({
  services_prices: z.array(
    z
      .object({
        service_id: z.number().nullable(),
        available: z.boolean().catch(false),
        pricing: z.object({ price_gross: z.number() }).nullable().catch(null),
      })
      .loose(),
  ),
});

const createdSchema = z.object({ package_id: z.union([z.number(), z.string()]).transform(String) });

const packageSchema = z
  .object({
    package_id: z.union([z.number(), z.string()]).transform(String),
    service: z.string(),
    state: z.string(),
    parcels: z.array(z.object({ package_no: z.string().nullable().catch(null) }).loose()).catch([]),
  })
  .loose();

const trackingSchema = z.object({
  parcels: z
    .record(
      z.string(),
      z
        .object({
          tracking: z
            .array(z.object({ state: z.string(), datetime: z.string().catch("") }).loose())
            .catch([]),
        })
        .loose(),
    )
    .catch({}),
});

// Account contracts change rarely; one list per hour is plenty.
const servicesTtlMs = 60 * 60 * 1000;

const knownServices = new Set<string>(["inpost", "dpd"]);

function parcelBody(parcel: Parcel) {
  return {
    ...parcelDimensions[parcel.size],
    weight: Math.max(parcel.weightGrams, 1) / 1000,
    type: "package",
  };
}

const sha256 = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export type FurgonetkaShippingOptions = {
  client: FurgonetkaClient;
  loadSettings: () => Promise<ShippingSettings>;
  // From the webhook settings in Furgonetka's panel. Without it every notification is refused.
  webhookToken?: string;
  // From readFurgonetkaMapConfig(); null without a map key.
  mapConfig?: PickupPointMapConfig | null;
  sleep?: Sleep;
};

export function createFurgonetkaShippingProvider({
  client,
  loadSettings,
  webhookToken,
  mapConfig = null,
  sleep = realSleep,
}: FurgonetkaShippingOptions): ShippingProvider {
  let services: { at: number; ids: Map<FurgonetkaService, number> } | null = null;

  async function serviceIds(): Promise<Map<FurgonetkaService, number>> {
    if (services && Date.now() - services.at < servicesTtlMs) {
      return services.ids;
    }
    const data = servicesSchema.parse(
      await client.json("GET", "/account/services", { version: 1 }),
    );
    const ids = new Map<FurgonetkaService, number>();
    for (const service of data.services) {
      // The first contract per carrier; an own contract would come with its own setup.
      if (knownServices.has(service.service) && !ids.has(service.service as FurgonetkaService)) {
        ids.set(service.service as FurgonetkaService, service.id);
      }
    }
    services = { at: Date.now(), ids };
    return ids;
  }

  async function serviceIdFor(carrier: ShippingCarrier): Promise<number> {
    const id = (await serviceIds()).get(serviceByCarrier[carrier]);
    if (id === undefined) {
      throw new Error(`Furgonetka account has no ${serviceByCarrier[carrier]} contract`);
    }
    return id;
  }

  function senderAddress({ sender, dispatch }: ShippingSettings, carrier: ShippingCarrier) {
    const dropOff =
      carrier === ShippingCarrier.INPOST_LOCKER &&
      dispatch.lockerDispatch === "drop_off" &&
      dispatch.lockerDropOffPointId;
    return {
      company: sender.company,
      name: sender.name,
      street: sender.street,
      postcode: sender.postalCode,
      city: sender.city,
      country_code: "PL",
      email: sender.email,
      phone: sender.phone,
      ...(dropOff ? { point: dispatch.lockerDropOffPointId } : {}),
    };
  }

  async function searchLockers(filters: Record<string, unknown>, phrase: string) {
    const data = pointsSchema.parse(
      await client.json("POST", "/points/map", {
        version: 1,
        body: {
          location: { search_phrase: phrase },
          filters: { services: ["inpost"], type: "parcel_machine", ...filters },
        },
      }),
    );
    return data.points.flatMap((raw) => {
      const point = pointSchema.safeParse(raw);
      return point.success && isUsableLocker(point.data) ? [point.data] : [];
    });
  }

  async function readPackage(externalId: string) {
    return packageSchema.parse(
      await client.json("GET", `/packages/${encodeURIComponent(externalId)}`, { version: 2 }),
    );
  }

  async function getTracking({ externalId }: { externalId: string }): Promise<ShipmentTracking> {
    const pkg = await readPackage(externalId);
    const trackingNumber = pkg.parcels[0]?.package_no || null;
    const data = trackingSchema.parse(
      await client.json("GET", `/packages/${encodeURIComponent(externalId)}/tracking`, {
        version: 2,
      }),
    );
    const events = Object.values(data.parcels).flatMap((parcel) => parcel.tracking);
    const latest = events.toSorted((a, b) => a.datetime.localeCompare(b.datetime)).at(-1);
    const service = knownServices.has(pkg.service) ? (pkg.service as FurgonetkaService) : "inpost";
    return {
      status: mapTrackingState(latest?.state ?? pkg.state),
      trackingNumber,
      trackingUrl: trackingNumber ? trackingUrlFor(service, trackingNumber) : null,
    };
  }

  async function buyPackage(
    input: CreateShipmentInput,
    onOrder: () => void,
  ): Promise<CreatedShipment> {
    const settings = await loadSettings();
    const serviceId = await serviceIdFor(input.carrier);
    const isLocker = input.carrier === ShippingCarrier.INPOST_LOCKER;
    if (isLocker && !input.pickupPointId) {
      throw new Error("A locker shipment needs a pickup point");
    }
    if (!isLocker && !input.receiver.address) {
      throw new Error("A courier shipment needs the receiver's address");
    }
    const { name, email, phone, address } = input.receiver;
    const receiver = isLocker
      ? { name, email, phone, country_code: "PL", point: input.pickupPointId }
      : {
          name,
          email,
          phone,
          street: address!.street,
          postcode: address!.postalCode,
          city: address!.city,
          country_code: "PL",
        };
    const body = {
      pickup: senderAddress(settings, input.carrier),
      receiver,
      service_id: serviceId,
      parcels: [parcelBody(input.parcel)],
      user_reference_number: input.reference,
    };

    // The same attempt, or without a key the same data, is the same command, so a retry never
    // creates a second parcel. A new attempt or changed data is a new command.
    const created = createdSchema.parse(
      await runCommand(client, {
        command: "create-package-command",
        uuid: commandUuid("create", input.orderId, input.attemptKey ?? sha256(body)),
        body,
        sleep,
      }),
    );
    onOrder();
    await runCommand(client, {
      command: "order-commands",
      uuid: commandUuid("order", input.orderId, created.package_id),
      body: {
        packages: [{ id: created.package_id }],
        label: { page_format: settings.dispatch.labelPageFormat, file_format: "pdf" },
        skip_email_send: true,
      },
      sleep,
    });

    const pkg = await readPackage(created.package_id);
    const trackingNumber = pkg.parcels[0]?.package_no || null;
    return {
      externalId: created.package_id,
      trackingNumber,
      trackingUrl: trackingNumber
        ? trackingUrlFor(serviceByCarrier[input.carrier], trackingNumber)
        : null,
    };
  }

  return {
    id: furgonetkaProviderId,
    webhookAcknowledgement: furgonetkaWebhookAck,

    pickupPointMap: () => mapConfig,

    async listMethods() {
      const ids = await serviceIds();
      const methods: ShippingProviderMethod[] = [];
      for (const service of ["inpost", "dpd"] as const) {
        if (!ids.has(service)) continue;
        for (const carrier of carriersByService[service]) {
          methods.push({ carrier, needsPickupPoint: carrier === ShippingCarrier.INPOST_LOCKER });
        }
      }
      return methods;
    },

    async quote({ carrier, parcel }) {
      try {
        const settings = await loadSettings();
        const serviceId = await serviceIdFor(carrier);
        const address = senderAddress(settings, carrier);
        // The price depends on the parcel and the service, not on the town in Poland.
        const receiver =
          carrier === ShippingCarrier.INPOST_LOCKER
            ? { ...address, point: settings.dispatch.lockerDropOffPointId ?? undefined }
            : { ...address, point: undefined };
        const data = priceSchema.parse(
          await client.json("POST", "/packages/calculate-price", {
            version: 2,
            body: {
              package: { pickup: address, receiver, parcels: [parcelBody(parcel)] },
              services: { service_id: [serviceId] },
            },
          }),
        );
        const price = data.services_prices.find(
          (entry) => entry.service_id === serviceId && entry.available,
        );
        return price?.pricing ? { costGross: Math.round(price.pricing.price_gross * 100) } : null;
      } catch (error) {
        if (error instanceof FurgonetkaApiError) {
          return null;
        }
        throw error;
      }
    },

    async findPickupPoints({ carrier, query, limit = 10 }) {
      const phrase = query.trim();
      if (carrier !== ShippingCarrier.INPOST_LOCKER || phrase.length < 2) {
        return [];
      }
      const points = await searchLockers({ limit }, phrase);
      return points.slice(0, limit).map(toPickupPoint);
    },

    async getPickupPoint({ carrier, pointId }) {
      if (carrier !== ShippingCarrier.INPOST_LOCKER || !/^[A-Za-z0-9-]{3,20}$/.test(pointId)) {
        return null;
      }
      try {
        const points = await searchLockers({ point_id: pointId }, pointId);
        const point = points.find((candidate) => candidate.code === pointId);
        return point ? toPickupPoint(point) : null;
      } catch (error) {
        // An id Furgonetka cannot place is a 404 on /location.
        if (error instanceof FurgonetkaApiError && error.status < 500) {
          return null;
        }
        throw error;
      }
    },

    async createShipment(input) {
      // Creating a package costs nothing; only the order command buys it.
      let ordering = false;
      try {
        return await buyPackage(input, () => {
          ordering = true;
        });
      } catch (error) {
        // The answer of a command is final: a retry of the attempt reads the same one.
        if (error instanceof FurgonetkaCommandError && error.status === "error") {
          markNotOrdered(error, "attempt");
        } else if (!ordering) {
          markNotOrdered(error, "request");
        }
        throw error;
      }
    },

    async getLabel({ externalId }) {
      const { dispatch } = await loadSettings();
      const response = await client.raw(
        "GET",
        `/packages/${encodeURIComponent(externalId)}/label`,
        {
          version: 1,
          accept: "application/pdf",
          query: { "label[page_format]": dispatch.labelPageFormat },
        },
      );
      // 204 until the carrier has issued the label.
      if (response.status === 204) {
        throw new Error("Furgonetka label is not ready yet");
      }
      return {
        contentType: "application/pdf" as const,
        data: new Uint8Array(await response.arrayBuffer()),
      };
    },

    getTracking,

    async verifyWebhook({ rawBody }) {
      if (!webhookToken) {
        return { kind: "invalid" };
      }
      let json: unknown;
      try {
        json = JSON.parse(rawBody);
      } catch {
        return { kind: "invalid" };
      }
      const payload = furgonetkaWebhookSchema.safeParse(json);
      if (!payload.success || !isFurgonetkaWebhookValid(payload.data, webhookToken)) {
        return { kind: "invalid" };
      }
      const { package_id: externalId, tracking } = payload.data;
      // The notification is a hint; the state is read again from the API. A package the account
      // does not own, such as the sample in Furgonetka's address check, is refused there.
      // (`partner_order_id` cannot tell the check apart: it is empty for API shipments too.)
      let current: ShipmentTracking;
      try {
        current = await getTracking({ externalId });
      } catch (error) {
        if (error instanceof FurgonetkaApiError && error.status < 500) {
          return { kind: "ignored" };
        }
        throw error;
      }
      return {
        kind: "status",
        eventId: `${externalId}:${tracking.state}:${tracking.datetime}`,
        externalId,
        status: current.status,
      };
    },
  };
}
