import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createFurgonetkaClient } from "@/lib/integrations/furgonetka/client";
import type { FurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import { createFurgonetkaShippingProvider } from "@/lib/integrations/furgonetka/shipping";
import type { ShippingSettings } from "@/lib/shipping/settings";
import { shippingDispatch, shippingSender } from "../../../prisma/seed-data";

// In-memory Furgonetka API serving the fixtures in tests/fixtures/furgonetka. Commands behave
// like the real ones: a repeated PUT under the same UUID is refused with `commandExists`.

const fixtureDir = fileURLToPath(new URL("../../fixtures/furgonetka/", import.meta.url));

export function fixture<T = Record<string, unknown>>(name: string): T {
  return JSON.parse(readFileSync(`${fixtureDir}${name}.json`, "utf8")) as T;
}

export const fakeConfig: FurgonetkaConfig = {
  sandbox: true,
  clientId: "client-id",
  clientSecret: "client-secret",
  apiBaseUrl: "https://api.sandbox.furgonetka.pl",
  redirectUri: "http://localhost:3000/api/integrations/furgonetka/callback",
};

export const fakeSettings: ShippingSettings = {
  sender: shippingSender,
  dispatch: shippingDispatch,
};

export const webhookToken = "unit-test-webhook-token";

// The parts of request bodies the fake looks at.
type FakeBody = {
  filters?: { point_id?: string; type?: string };
  packages?: { id: string }[];
};

type Recorded = { method: string; path: string; headers: Headers; body: unknown };

const errors = (path: string, code: string) => ({
  errors: [{ path, message: "sent values may appear here", details: "", code }],
});

export function createFurgonetkaFake() {
  const calls: Recorded[] = [];
  const commands = new Map<string, { command: string; body: unknown; packageId: string }>();
  // Package id -> tracking state, for packages created through the fake.
  const states = new Map<string, string>();
  let nextPackageId = 21900001;
  let orderResult: "successful" | "error" = "successful";

  const fetchFn: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as FakeBody) : undefined;
    calls.push({
      method,
      path: url.pathname + url.search,
      headers: new Headers(init?.headers),
      body,
    });
    const path = url.pathname;

    if (method === "GET" && path === "/account/services") {
      return Response.json(fixture("account-services"));
    }
    if (method === "POST" && path === "/points/map") {
      const pointId = body?.filters?.point_id as string | undefined;
      if (pointId) {
        const all = fixture<{ points: { code: string }[] }>("points-inpost-elblag").points;
        return Response.json({ points: all.filter((point) => point.code === pointId) });
      }
      return Response.json(
        fixture(
          body?.filters?.type === "parcel_machine"
            ? "points-lockers-elblag"
            : "points-inpost-elblag",
        ),
      );
    }
    if (method === "POST" && path === "/packages/calculate-price") {
      return Response.json(fixture("price-inpost"));
    }

    const command = path.match(/^\/(create-package-command|order-commands)\/([0-9a-f-]{36})$/);
    if (command) {
      const [, name, uuid] = command as unknown as [string, string, string];
      if (method === "PUT") {
        if (commands.has(uuid)) {
          return Response.json(errors("/uuid", "commandExists"), { status: 400 });
        }
        const packageId =
          name === "create-package-command"
            ? String(nextPackageId++)
            : String(body?.packages?.[0]?.id);
        commands.set(uuid, { command: name, body, packageId });
        if (name === "create-package-command") states.set(packageId, "waiting");
        if (name === "order-commands" && orderResult === "successful")
          states.set(packageId, "ordered");
        return Response.json({ uuid });
      }
      const stored = commands.get(uuid);
      if (!stored) {
        return Response.json(errors("/uuid", "commandNotExists"), { status: 400 });
      }
      if (name === "create-package-command") {
        return Response.json({
          ...fixture("command-create-successful"),
          uuid,
          package_id: Number(stored.packageId),
        });
      }
      return Response.json({
        ...fixture(orderResult === "successful" ? "command-order-successful" : "command-error"),
        uuid,
      });
    }

    const pkg = path.match(/^\/packages\/([\w-]+)(\/tracking|\/label)?$/);
    if (pkg && method === "GET") {
      const [, id, sub] = pkg as unknown as [string, string, string | undefined];
      const state = states.get(id);
      if (!state) {
        return Response.json(errors("/package_id", "packageOwner"), { status: 400 });
      }
      const trackingNumber = `6200000000000000000${id}`;
      if (sub === "/label") {
        return state === "waiting"
          ? new Response(null, { status: 204 })
          : new Response(new TextEncoder().encode("%PDF-1.4\n% fake label\n"), {
              headers: { "content-type": "application/pdf" },
            });
      }
      if (sub === "/tracking") {
        return Response.json({
          parcels: {
            [trackingNumber]: {
              tracking:
                state === "waiting" || state === "ordered"
                  ? []
                  : [{ state, datetime: "2026-11-05 14:01:00" }],
              additionalInfoTracking: { pickupTrackingUrl: null, deliveryTrackingUrl: null },
            },
          },
        });
      }
      return Response.json({
        ...fixture("package-ordered"),
        package_id: /^\d+$/.test(id) ? Number(id) : id,
        service: "inpost",
        state: state === "waiting" || state === "ordered" ? state : "ordered",
        parcels: [{ package_no: trackingNumber }],
      });
    }

    return Response.json(errors(path, "notFoundInFake"), { status: 404 });
  };

  const auth = {
    getAccessToken: async () => "fake-access-token",
    recoverFromUnauthorized: async () => "fake-access-token",
    ensureFresh: async () => ({ refreshed: false }),
  };

  return {
    calls,
    commands,
    fetchFn,
    // Moves a package to a tracking state, as the sandbox simulation does.
    setState: (packageId: string, state: string) => states.set(packageId, state),
    failOrders: () => {
      orderResult = "error";
    },
    provider: (settings: ShippingSettings = fakeSettings) =>
      createFurgonetkaShippingProvider({
        client: createFurgonetkaClient({ config: fakeConfig, auth, fetchFn }),
        loadSettings: async () => settings,
        webhookToken,
        sleep: async () => {},
      }),
  };
}
