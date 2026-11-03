// Records Furgonetka sandbox responses for the contract tests: npm run furgonetka:record
// Read-only (nothing is created or ordered) and sandbox only. Each response is parsed down to
// the fields the module reads, so no address, phone number or e-mail ends up in the repository.
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { getFurgonetkaAuth } from "../src/lib/integrations/furgonetka";
import { createFurgonetkaClient } from "../src/lib/integrations/furgonetka/client";
import { requireFurgonetkaConfig } from "../src/lib/integrations/furgonetka/config";

const config = requireFurgonetkaConfig();
if (!config.sandbox) {
  console.error("Recording runs on the sandbox only.");
  process.exit(1);
}
const client = createFurgonetkaClient({ config, auth: getFurgonetkaAuth()! });
const dir = "tests/fixtures/furgonetka";
mkdirSync(dir, { recursive: true });

function save(name: string, value: unknown) {
  writeFileSync(`${dir}/${name}.json`, `${JSON.stringify(value, null, 2)}\n`);
  console.log(`recorded ${name}`);
}

const id = z.union([z.number(), z.string()]);

const servicesSchema = z.object({
  services: z.array(
    z.object({ id: z.number(), service: z.string(), name: z.string(), owner: z.string() }),
  ),
});

// Pickup points are public business data; only what the module maps is kept.
const hours = z.object({ start_hour: z.string(), end_hour: z.string() }).nullable().optional();
const pointsSchema = z.object({
  points: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      type: z.string(),
      service: z.string(),
      service_type: z.string().nullable(),
      active: z.boolean(),
      is_delivery_point: z.boolean(),
      address: z.object({
        street: z.string(),
        house_number: z.string().nullable(),
        postcode: z.string(),
        city: z.string(),
      }),
      opening_hours: z
        .object({
          monday: hours,
          tuesday: hours,
          wednesday: hours,
          thursday: hours,
          friday: hours,
          saturday: hours,
          sunday: hours,
        })
        .nullable(),
    }),
  ),
});

const packageListSchema = z.object({ packages: z.array(z.object({ package_id: id })) });

const packageSchema = z.object({
  package_id: id,
  service: z.string(),
  state: z.string(),
  parcels: z.array(z.object({ package_no: z.string().nullable() })),
});

const trackingSchema = z.object({
  parcels: z.record(
    z.string(),
    z.object({
      tracking: z.array(z.object({ state: z.string(), datetime: z.string() })),
      additionalInfoTracking: z.object({
        pickupTrackingUrl: z.string().nullable(),
        deliveryTrackingUrl: z.string().nullable(),
      }),
    }),
  ),
});

const priceSchema = z.object({
  services_prices: z.array(
    z.object({
      service_id: z.number().nullable(),
      service: z.string(),
      available: z.boolean(),
      pricing: z.object({ price_gross: z.number() }).nullable(),
    }),
  ),
});

const searchPoints = async (filters: Record<string, unknown>, phrase = "Elbląg") =>
  pointsSchema.parse(
    await client.json("POST", "/points/map", {
      version: 1,
      body: { location: { search_phrase: phrase }, filters: { services: ["inpost"], ...filters } },
    }),
  );

const services = servicesSchema.parse(
  await client.json("GET", "/account/services", { version: 1 }),
);
save("account-services", services);

save("points-inpost-elblag", await searchPoints({ limit: 6 }));
const lockers = await searchPoints({ type: "parcel_machine", limit: 3 });
save("points-lockers-elblag", lockers);
const firstLocker = lockers.points[0]!.code;
save(
  "point-by-id",
  await searchPoints({ type: "parcel_machine", point_id: firstLocker }, firstLocker),
);

const list = packageListSchema.parse(
  await client.json("GET", "/packages", { version: 2, query: { list_type: "ordered", limit: 1 } }),
);
const packageId = String(list.packages[0]!.package_id);
save(
  "package-ordered",
  packageSchema.parse(await client.json("GET", `/packages/${packageId}`, { version: 2 })),
);
save(
  "tracking-no-events",
  trackingSchema.parse(await client.json("GET", `/packages/${packageId}/tracking`, { version: 2 })),
);

const inpost = services.services.find((service) => service.service === "inpost")!.id;
const address = {
  company: "3DP Test",
  name: "Jan Nadawca",
  street: "ul. Testowa 1",
  postcode: "82-300",
  city: "Elbląg",
  country_code: "PL",
};
save(
  "price-inpost",
  priceSchema.parse(
    await client.json("POST", "/packages/calculate-price", {
      version: 2,
      body: {
        package: {
          pickup: address,
          receiver: { ...address, point: firstLocker },
          parcels: [{ width: 38, depth: 64, height: 8, weight: 0.5, type: "package" }],
        },
        services: { service_id: [inpost] },
      },
    }),
  ),
);
