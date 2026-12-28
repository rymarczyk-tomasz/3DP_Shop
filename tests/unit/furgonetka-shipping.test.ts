import { beforeAll, describe, expect, it, vi } from "vitest";
import { ParcelSize, ShipmentStatus, ShippingCarrier } from "@/generated/prisma/enums";
import { createFurgonetkaClient, FurgonetkaApiError } from "@/lib/integrations/furgonetka/client";
import { createFurgonetkaShippingProvider } from "@/lib/integrations/furgonetka/shipping";
import { readFurgonetkaMapConfig } from "@/lib/integrations/furgonetka/map";
import { getShippingProviderById } from "@/lib/shipping/registry";
import {
  commandUuid,
  FurgonetkaCommandError,
  runCommand,
} from "@/lib/integrations/furgonetka/commands";
import {
  formatOpeningHours,
  mapTrackingState,
  trackingUrlFor,
} from "@/lib/integrations/furgonetka/mapping";
import {
  furgonetkaWebhookControl,
  isFurgonetkaWebhookValid,
  type FurgonetkaWebhook,
} from "@/lib/integrations/furgonetka/webhook";
import { notOrderedScope } from "@/lib/shipping/not-ordered";
import { computeParcel } from "@/lib/shipping/parcel";
import type { CreateShipmentInput } from "@/lib/shipping/types";
import { describeShippingProviderContract } from "./contracts/shipping-provider.contract";
import {
  createFurgonetkaFake,
  fakeConfig,
  fakeSettings,
  fixture,
  webhookToken,
} from "./helpers/furgonetka-fake";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = "unit-test-encryption-key-at-least-32-chars";
});

const stateByStatus: Partial<Record<ShipmentStatus, string>> = {
  [ShipmentStatus.DELIVERED]: "delivered",
  [ShipmentStatus.RETURNED]: "returned",
};

function signedWebhook(payload: Omit<FurgonetkaWebhook, "control">) {
  const body = { ...payload, control: furgonetkaWebhookControl(payload, webhookToken) };
  return {
    headers: new Headers({ "content-type": "application/json" }),
    rawBody: JSON.stringify(body),
  };
}

{
  const fake = createFurgonetkaFake();
  describeShippingProviderContract("furgonetka", {
    create: () => fake.provider(),
    pickupPointQuery: "Elbląg",
    statusWebhook: ({ externalId, status }) => {
      fake.setState(externalId, stateByStatus[status] ?? "transit");
      return signedWebhook({
        package_id: externalId,
        package_no: "620000000000000000000001",
        partner_order_id: "1001",
        tracking: {
          state: stateByStatus[status] ?? "transit",
          description: "Przesyłka odebrana",
          datetime: "2026-11-05 14:01:00",
          branch: "",
        },
      });
    },
    tamperWebhook: (request) => ({
      ...request,
      rawBody: request.rawBody.replace('"delivered"', '"returned"'),
    }),
  });
}

const fakeAuth = {
  getAccessToken: async () => "t",
  recoverFromUnauthorized: async () => "t",
  ensureFresh: async () => ({ refreshed: false }),
};

const lockerShipment: CreateShipmentInput = {
  orderId: "order_locker",
  orderNumber: 1002,
  carrier: ShippingCarrier.INPOST_LOCKER,
  parcel: { size: ParcelSize.B, weightGrams: 1250 },
  receiver: { name: "Anna Testowa", email: "anna@example.com", phone: "500600701" },
  pickupPointId: "ELB163",
  reference: "1002",
};

describe("Furgonetka REST client", () => {
  it("sends the API version in Accept and Content-Type, and the bearer token", async () => {
    const fake = createFurgonetkaFake();
    await fake
      .provider()
      .quote({ carrier: ShippingCarrier.INPOST_LOCKER, parcel: lockerShipment.parcel });
    const price = fake.calls.find((call) => call.path === "/packages/calculate-price")!;
    expect(price.headers.get("accept")).toBe("application/vnd.furgonetka.v2+json");
    expect(price.headers.get("content-type")).toBe("application/vnd.furgonetka.v2+json");
    expect(price.headers.get("authorization")).toBe("Bearer fake-access-token");
  });

  it("retries once with the current token after a 401", async () => {
    const tokens = ["old-token", "new-token"];
    const fetchFn = vi.fn<typeof fetch>(async (_url, init) =>
      new Headers(init?.headers).get("authorization") === "Bearer new-token"
        ? Response.json({ ok: true })
        : Response.json({ code: "unauthorized", message: "", details: "" }, { status: 401 }),
    );
    const auth = {
      getAccessToken: async () => tokens[0]!,
      recoverFromUnauthorized: vi.fn(async () => tokens[1]!),
      ensureFresh: async () => ({ refreshed: false }),
    };
    const client = createFurgonetkaClient({ config: fakeConfig, auth, fetchFn });
    await expect(client.json("GET", "/account/services", { version: 1 })).resolves.toEqual({
      ok: true,
    });
    expect(auth.recoverFromUnauthorized).toHaveBeenCalledWith("old-token");
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("keeps only paths and codes of an error, never the messages", async () => {
    const fetchFn = async () =>
      Response.json(
        {
          errors: [
            {
              path: "/receiver/city",
              message: "Elbląg ≠ 00-001",
              details: "",
              code: "cityNotMatchToPostalCode",
            },
          ],
        },
        { status: 400 },
      );
    const client = createFurgonetkaClient({ config: fakeConfig, auth: fakeAuth, fetchFn });
    const error = await client
      .json("POST", "/packages/validate", { version: 2, body: {} })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FurgonetkaApiError);
    expect((error as FurgonetkaApiError).hasCode("cityNotMatchToPostalCode")).toBe(true);
    expect((error as Error).message).toBe(
      "Furgonetka API HTTP 400 (/receiver/city:cityNotMatchToPostalCode)",
    );
  });
});

describe("Furgonetka commands", () => {
  it("derives a stable, valid UUID from the parts", () => {
    const uuid = commandUuid("create", "order_1", "hash");
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(commandUuid("create", "order_1", "hash")).toBe(uuid);
    expect(commandUuid("create", "order_2", "hash")).not.toBe(uuid);
  });

  it("reads the earlier run when the command already exists", async () => {
    const fake = createFurgonetkaFake();
    const client = createFurgonetkaClient({
      config: fakeConfig,
      auth: fakeAuth,
      fetchFn: fake.fetchFn,
    });
    const uuid = commandUuid("create", "order_1");
    const options = { command: "create-package-command", uuid, body: {}, sleep: async () => {} };
    const first = await runCommand(client, options);
    const second = await runCommand(client, options);
    expect(second.package_id).toBe(first.package_id);
    expect(fake.commands.size).toBe(1);
  });

  it("turns a refused command into an error with its codes", async () => {
    const fake = createFurgonetkaFake();
    fake.failOrders();
    await expect(fake.provider().createShipment(lockerShipment)).rejects.toThrow(
      FurgonetkaCommandError,
    );
    await expect(fake.provider().createShipment(lockerShipment)).rejects.toThrow(
      "Furgonetka order-commands error (/packages/id/21900001:carrierConnectionError)",
    );
  });

  it("marks only the errors after which nothing was ordered", async () => {
    const failure = async (path: string, answer: () => Response, refuse = false) => {
      const fake = createFurgonetkaFake();
      if (refuse) fake.failOrders();
      const provider = createFurgonetkaShippingProvider({
        client: createFurgonetkaClient({
          config: fakeConfig,
          auth: fakeAuth,
          fetchFn: async (url, init) =>
            path && String(url).includes(path) ? answer() : fake.fetchFn(url, init),
        }),
        loadSettings: async () => fakeSettings,
        webhookToken,
        sleep: async () => {},
      });
      return provider.createShipment(lockerShipment).catch((error: unknown) => error);
    };
    const down = () => Response.json({}, { status: 503 });
    const running = () => Response.json({ status: "running", errors: [] });
    const gone = () => Response.json({}, { status: 404 });
    expect(notOrderedScope(await failure("/create-package-command/", down))).toBe("request");
    expect(notOrderedScope(await failure("", down, true))).toBe("attempt");
    for (const unclear of [
      await failure("/order-commands/", down),
      await failure("/order-commands/", running),
      // Bought; only reading the tracking number failed.
      await failure("/packages/", gone),
    ]) {
      expect(unclear).toBeInstanceOf(Error);
      expect(notOrderedScope(unclear)).toBeNull();
    }
  });

  it("gives up when a command keeps running", async () => {
    const fetchFn = async (_url: unknown, init?: RequestInit) =>
      init?.method === "PUT"
        ? Response.json({ uuid: "x" })
        : Response.json({ status: "running", errors: [] });
    const client = createFurgonetkaClient({ config: fakeConfig, auth: fakeAuth, fetchFn });
    await expect(
      runCommand(client, {
        command: "order-commands",
        uuid: commandUuid("x"),
        body: {},
        sleep: async () => {},
      }),
    ).rejects.toThrow("Furgonetka order-commands timeout");
  });
});

describe("Furgonetka ShippingProvider", () => {
  it("offers the locker, the InPost courier and DPD from the account's contracts", async () => {
    await expect(createFurgonetkaFake().provider().listMethods()).resolves.toEqual([
      { carrier: ShippingCarrier.INPOST_LOCKER, needsPickupPoint: true },
      { carrier: ShippingCarrier.INPOST_COURIER, needsPickupPoint: false },
      { carrier: ShippingCarrier.DPD, needsPickupPoint: false },
    ]);
  });

  it("quotes the shop's cost in grosze", async () => {
    const quote = await createFurgonetkaFake()
      .provider()
      .quote({ carrier: ShippingCarrier.INPOST_LOCKER, parcel: lockerShipment.parcel });
    expect(quote).toEqual({ costGross: 1583 });
  });

  it("finds lockers only, never PaczkoPunkt counters, and maps the address", async () => {
    const points = await createFurgonetkaFake()
      .provider()
      .findPickupPoints({ carrier: ShippingCarrier.INPOST_LOCKER, query: "Elbląg", limit: 10 });
    expect(points.map((point) => point.id)).toEqual(["ELB163", "ELB12N", "ELB32M"]);
    expect(points[0]).toMatchObject({
      address: { postalCode: "82-300", city: "Elbląg", country: "PL" },
    });
  });

  it("does not search for couriers or for a too short phrase", async () => {
    const fake = createFurgonetkaFake();
    const provider = fake.provider();
    await expect(
      provider.findPickupPoints({ carrier: ShippingCarrier.DPD, query: "Elbląg" }),
    ).resolves.toEqual([]);
    await expect(
      provider.findPickupPoints({ carrier: ShippingCarrier.INPOST_LOCKER, query: " a " }),
    ).resolves.toEqual([]);
    expect(fake.calls).toHaveLength(0);
  });

  it("refuses a PaczkoPunkt and a malformed id as the chosen locker", async () => {
    const provider = createFurgonetkaFake().provider();
    await expect(
      provider.getPickupPoint({ carrier: ShippingCarrier.INPOST_LOCKER, pointId: "POP-ELB21" }),
    ).resolves.toBeNull();
    await expect(
      provider.getPickupPoint({ carrier: ShippingCarrier.INPOST_LOCKER, pointId: "<script>" }),
    ).resolves.toBeNull();
  });

  it("sends a locker parcel from the drop-off locker with the order number on the label", async () => {
    const fake = createFurgonetkaFake();
    const created = await fake.provider().createShipment(lockerShipment);
    const create = [...fake.commands.values()].find(
      (command) => command.command === "create-package-command",
    )!;
    expect(create.body).toMatchObject({
      pickup: { company: "3DP Test", point: fakeSettings.dispatch.lockerDropOffPointId },
      receiver: { name: "Anna Testowa", point: "ELB163" },
      service_id: 12193822,
      parcels: [{ width: 38, depth: 64, height: 19, weight: 1.25, type: "package" }],
      user_reference_number: "1002",
    });
    expect(create.body).not.toHaveProperty("parcels.0.value");
    const order = [...fake.commands.values()].find(
      (command) => command.command === "order-commands",
    )!;
    expect(order.body).toMatchObject({
      label: { page_format: "a6", file_format: "pdf" },
      skip_email_send: true,
    });
    expect(created.trackingUrl).toMatch(/^https:\/\/inpost\.pl\/sledzenie-przesylek\?number=/);
  });

  it("sends a courier parcel to the address, collected without a pickup point", async () => {
    const fake = createFurgonetkaFake();
    await fake.provider().createShipment({
      ...lockerShipment,
      orderId: "order_dpd",
      carrier: ShippingCarrier.DPD,
      pickupPointId: undefined,
      receiver: {
        ...lockerShipment.receiver,
        address: {
          street: "ul. Grunwaldzka 2",
          postalCode: "82-300",
          city: "Elbląg",
          country: "PL",
        },
      },
    });
    const create = [...fake.commands.values()].find(
      (command) => command.command === "create-package-command",
    )!;
    expect(create.body).toMatchObject({
      service_id: 12193817,
      receiver: { street: "ul. Grunwaldzka 2" },
    });
    expect(create.body).not.toHaveProperty("pickup.point");
    expect(create.body).not.toHaveProperty("receiver.point");
  });

  it("creates a new command when the order's data changes", async () => {
    const fake = createFurgonetkaFake();
    const first = await fake.provider().createShipment(lockerShipment);
    const changed = await fake
      .provider()
      .createShipment({ ...lockerShipment, pickupPointId: "ELB12N" });
    expect(changed.externalId).not.toBe(first.externalId);
  });

  it("returns the parcel of the same attempt when the data changed after a lost answer", async () => {
    const fake = createFurgonetkaFake();
    const first = await fake.provider().createShipment({ ...lockerShipment, attemptKey: "a" });
    const changed = { ...lockerShipment, pickupPointId: "ELB12N" };
    const retried = await fake.provider().createShipment({ ...changed, attemptKey: "a" });
    expect(retried.externalId).toBe(first.externalId);
    const next = await fake.provider().createShipment({ ...changed, attemptKey: "b" });
    expect(next.externalId).not.toBe(first.externalId);
  });

  it("asks for the label in the page format from the settings", async () => {
    const fake = createFurgonetkaFake();
    const { externalId } = await fake.provider().createShipment(lockerShipment);
    await fake
      .provider({ ...fakeSettings, dispatch: { ...fakeSettings.dispatch, labelPageFormat: "a4" } })
      .getLabel({ externalId });
    const label = fake.calls.find((call) => call.path.includes("/label"))!;
    expect(decodeURIComponent(label.path)).toContain("label[page_format]=a4");
    expect(label.headers.get("accept")).toBe("application/pdf");
  });

  it("reads tracking from the latest event", async () => {
    const fake = createFurgonetkaFake();
    const { externalId } = await fake.provider().createShipment(lockerShipment);
    await expect(fake.provider().getTracking({ externalId })).resolves.toMatchObject({
      status: ShipmentStatus.CREATED,
    });
    fake.setState(externalId, "waiting-for-receiver");
    await expect(fake.provider().getTracking({ externalId })).resolves.toMatchObject({
      status: ShipmentStatus.READY_FOR_PICKUP,
    });
  });

  it("answers webhooks with the body Furgonetka expects", () => {
    expect(createFurgonetkaFake().provider().webhookAcknowledgement).toEqual({ status: "OK" });
  });

  it("ignores the address check, whose sample package is not on the account", async () => {
    const provider = createFurgonetkaFake().provider();
    const request = signedWebhook({
      ...fixture<FurgonetkaWebhook>("webhook-delivered"),
      package_id: "99999999",
      partner_order_id: "",
    });
    await expect(provider.verifyWebhook!(request)).resolves.toEqual({ kind: "ignored" });
  });

  it("reads a notification without partner_order_id, as Furgonetka sends for API shipments", async () => {
    const fake = createFurgonetkaFake();
    const { externalId } = await fake.provider().createShipment(lockerShipment);
    fake.setState(externalId, "delivered");
    const request = signedWebhook({
      ...fixture<FurgonetkaWebhook>("webhook-delivered"),
      package_id: externalId,
      partner_order_id: "",
    });
    await expect(fake.provider().verifyWebhook!(request)).resolves.toMatchObject({
      kind: "status",
      externalId,
      status: ShipmentStatus.DELIVERED,
    });
  });

  it("refuses every webhook while no token is configured", async () => {
    const fake = createFurgonetkaFake();
    const untokened = createFurgonetkaShippingProvider({
      client: createFurgonetkaClient({ config: fakeConfig, auth: fakeAuth, fetchFn: fake.fetchFn }),
      loadSettings: async () => fakeSettings,
    });
    const request = signedWebhook(fixture<FurgonetkaWebhook>("webhook-delivered"));
    await expect(untokened.verifyWebhook!(request)).resolves.toEqual({ kind: "invalid" });
  });
});

describe("Furgonetka mapping", () => {
  it.each([
    ["ordered", ShipmentStatus.CREATED],
    ["transit", ShipmentStatus.IN_TRANSIT],
    ["waiting-for-receiver", ShipmentStatus.READY_FOR_PICKUP],
    ["delivered", ShipmentStatus.DELIVERED],
    ["returned", ShipmentStatus.RETURNED],
    ["delivery-problem", ShipmentStatus.EXCEPTION],
    ["a-state-added-later", ShipmentStatus.IN_TRANSIT],
  ])("maps %s to %s", (state, status) => {
    expect(mapTrackingState(state)).toBe(status);
  });

  it("formats opening hours for the checkout list", () => {
    const day = (start_hour: string, end_hour: string) => ({ start_hour, end_hour });
    const allDay = day("00:00", "23:59");
    expect(
      formatOpeningHours({
        monday: allDay,
        tuesday: allDay,
        wednesday: allDay,
        thursday: allDay,
        friday: allDay,
        saturday: allDay,
        sunday: allDay,
      }),
    ).toBe("24/7");
    const shop = day("10:00", "18:00");
    expect(
      formatOpeningHours({
        monday: shop,
        tuesday: shop,
        wednesday: shop,
        thursday: shop,
        friday: shop,
        saturday: day("10:00", "14:00"),
        sunday: null,
      }),
    ).toBe("pn.–pt. 10:00–18:00, sob. 10:00–14:00, niedz. nieczynne");
    expect(formatOpeningHours(null)).toBeUndefined();
  });

  it("links to the carrier's own tracking page", () => {
    expect(trackingUrlFor("dpd", "123 45")).toBe(
      "https://tracktrace.dpd.com.pl/parcelDetails?typ=1&p1=123%2045",
    );
    expect(trackingUrlFor("inpost", "620")).toBe(
      "https://inpost.pl/sledzenie-przesylek?number=620",
    );
  });

  it("checks the webhook checksum over the fields in Furgonetka's order", () => {
    const payload = fixture<FurgonetkaWebhook>("webhook-delivered");
    const control = furgonetkaWebhookControl(payload, "salt");
    // md5("21900001" + "620000000000000000000001" + "1001" + "delivered" + "Przesyłka odebrana" + "2026-11-05 14:01:00" + "" + "salt")
    expect(control).toMatch(/^[0-9a-f]{32}$/);
    expect(isFurgonetkaWebhookValid({ ...payload, package_id: "21900001", control }, "salt")).toBe(
      true,
    );
    expect(isFurgonetkaWebhookValid({ ...payload, package_id: "21900001", control }, "other")).toBe(
      false,
    );
  });
});

describe("computeParcel", () => {
  it("takes the largest size and the total weight, warning about missing weights", () => {
    expect(
      computeParcel([
        { sku: "A1", quantity: 2, product: { parcelSize: ParcelSize.A, weightGrams: 120 } },
        { sku: "B1", quantity: 1, product: { parcelSize: ParcelSize.B, weightGrams: null } },
        { sku: "GONE", quantity: 1, product: null },
      ]),
    ).toEqual({
      parcel: { size: ParcelSize.B, weightGrams: 240 + 500 + 500 },
      warnings: [
        { sku: "B1", reason: "missing_weight" },
        { sku: "GONE", reason: "missing_product" },
      ],
    });
  });
});

describe("pickup point map", () => {
  it("is off without a map key and follows FURGONETKA_SANDBOX with one", () => {
    expect(readFurgonetkaMapConfig({})).toBeNull();
    expect(readFurgonetkaMapConfig({ NEXT_PUBLIC_FURGONETKA_MAP_KEY: "  " })).toBeNull();
    expect(readFurgonetkaMapConfig({ NEXT_PUBLIC_FURGONETKA_MAP_KEY: "key" })).toEqual({
      kind: "furgonetka",
      apiKey: "key",
      sandbox: true,
    });
    expect(
      readFurgonetkaMapConfig({
        NEXT_PUBLIC_FURGONETKA_MAP_KEY: "key",
        FURGONETKA_SANDBOX: "false",
      }),
    ).toMatchObject({ sandbox: false });
  });

  it("is offered by the Furgonetka provider only with a config", () => {
    const fake = createFurgonetkaFake();
    const client = createFurgonetkaClient({
      config: fakeConfig,
      auth: fakeAuth,
      fetchFn: fake.fetchFn,
    });
    const loadSettings = async () => fakeSettings;
    const config = { kind: "furgonetka", apiKey: "key", sandbox: true } as const;
    expect(
      createFurgonetkaShippingProvider({ client, loadSettings }).pickupPointMap?.(),
    ).toBeNull();
    expect(
      createFurgonetkaShippingProvider({
        client,
        loadSettings,
        mapConfig: config,
      }).pickupPointMap?.(),
    ).toEqual(config);
  });

  it("is never offered by the mock outside the e2e flag", () => {
    expect(
      getShippingProviderById("mock", { MOCK_PAYMENT_SECRET: "m".repeat(16) })?.pickupPointMap?.(),
    ).toBeNull();
    expect(
      getShippingProviderById("mock", {
        MOCK_PAYMENT_SECRET: "m".repeat(16),
        E2E_MOCK_PICKUP_MAP: "1",
      })?.pickupPointMap?.(),
    ).toMatchObject({ kind: "furgonetka" });
    expect(
      getShippingProviderById("mock", {
        NODE_ENV: "production",
        MOCK_PAYMENT_SECRET: "m".repeat(16),
        E2E_MOCK_PICKUP_MAP: "1",
      }),
    ).toBeNull();
  });
});
