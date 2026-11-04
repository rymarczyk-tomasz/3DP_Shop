// Sends a paid order through the configured shipping provider, until the admin panel has the
// "Nadaj paczkę" button (stage 10). Development only.
//   npm run ship -- <order number>
//   npm run ship -- <order number> --manual <tracking number> [tracking URL]
import "dotenv/config";
import { db } from "../src/lib/db";
import { configuredShippingProviderId } from "../src/lib/shipping/registry";
import { recordManualShipment, shipOrder } from "../src/lib/shipping/ship-order";

if (process.env.NODE_ENV === "production") {
  console.error("npm run ship is for development; production uses the admin panel.");
  process.exit(1);
}

const [numberArg, flag, trackingNumber, trackingUrl] = process.argv.slice(2);
const number = Number(numberArg);
if (
  !Number.isSafeInteger(number) ||
  (flag !== undefined && (flag !== "--manual" || !trackingNumber))
) {
  console.error(
    "Usage: npm run ship -- <order number> [--manual <tracking number> [tracking URL]]",
  );
  process.exit(1);
}

const order = await db.order.findUnique({ where: { number }, select: { id: true } });
if (!order) {
  console.error(`Order ${number} not found.`);
  process.exit(1);
}

const result =
  flag === "--manual"
    ? await recordManualShipment(
        order.id,
        { trackingNumber: trackingNumber!, trackingUrl },
        {
          actorLabel: "script:ship",
        },
      )
    : await shipOrder(order.id, { actorLabel: "script:ship" });

console.log(
  `Order ${number}: ${result.kind} via ${result.shipment.provider}` +
    ` (configured: ${configuredShippingProviderId()})`,
);
console.log(
  `Tracking: ${result.shipment.trackingNumber ?? "-"} ${result.shipment.trackingUrl ?? ""}`,
);
for (const warning of result.warnings) {
  console.warn(`Warning: SKU ${warning.sku} ${warning.reason}, counted as the default weight.`);
}
await db.$disconnect();
