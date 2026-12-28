import {
  shippingDispatchKey,
  shippingDispatchSchema,
  shippingSenderKey,
  shippingSenderSchema,
  type ShippingSettings,
} from "@/lib/shipping/settings";

export class ShippingSettingsMissingError extends Error {
  constructor(readonly keys: readonly string[]) {
    super(`Shipping settings missing or invalid: ${keys.join(", ")}`);
    this.name = "ShippingSettingsMissingError";
  }
}

// Production has none until the owner enters them in the shipping panel, so creating a shipment fails
// with a clear message instead of sending placeholder data to the broker.
// The database is loaded on first use, because the shipping registry imports this module.
export async function loadShippingSettings(): Promise<ShippingSettings> {
  const { db } = await import("@/lib/db");
  const rows = await db.storeSetting.findMany({
    where: { key: { in: [shippingSenderKey, shippingDispatchKey] } },
  });
  const value = (key: string) => rows.find((row) => row.key === key)?.value;
  const sender = shippingSenderSchema.safeParse(value(shippingSenderKey));
  const dispatch = shippingDispatchSchema.safeParse(value(shippingDispatchKey));
  if (!sender.success || !dispatch.success) {
    throw new ShippingSettingsMissingError(
      [!sender.success && shippingSenderKey, !dispatch.success && shippingDispatchKey].filter(
        (key): key is string => Boolean(key),
      ),
    );
  }
  return { sender: sender.data, dispatch: dispatch.data };
}
