import { z } from "zod";

// StoreSetting key, set in the shipping panel. Grosze, compared after discounts.
export const freeShippingThresholdKey = "freeShippingThresholdGross";

export const freeShippingThresholdSchema = z.number().int().positive();

// How soon ready products leave, in the owner's words, for example "24–48 h". Only the bar above the
// header shows it; products and orders count their own days (src/lib/orders/dispatch-time.ts).
export const dispatchTimeKey = "dispatchTime";

export const dispatchTimeSchema = z.string().trim().min(1);

// The shop as the sender on labels and the place couriers would collect from. Brokers refuse
// digits in a person's name, so the shop's name goes in `company`.
export const shippingSenderKey = "shippingSender";

export const shippingSenderSchema = z.object({
  company: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(80),
  street: z.string().trim().min(2).max(100),
  postalCode: z.string().regex(/^\d{2}-\d{3}$/),
  city: z.string().trim().min(2).max(60),
  phone: z.string().trim().min(9).max(20),
  email: z.email(),
});

export type ShippingSender = z.infer<typeof shippingSenderSchema>;

// How parcels leave the shop, changeable without code.
export const shippingDispatchKey = "shippingDispatch";

export const shippingDispatchSchema = z
  .object({
    // drop_off: the owner puts locker parcels into a locker; courier_pickup: a courier collects them.
    lockerDispatch: z.enum(["drop_off", "courier_pickup"]),
    // Locker the owner drops parcels at, required for drop_off.
    lockerDropOffPointId: z.string().trim().min(3).max(20).nullable(),
    // panel: the shop never books a courier; the owner does it in the broker's panel.
    courierPickup: z.enum(["panel"]),
    // a6 for the thermal printer, a4 for an ordinary one.
    labelPageFormat: z.enum(["a6", "a4"]),
  })
  .refine((value) => value.lockerDispatch !== "drop_off" || value.lockerDropOffPointId, {
    path: ["lockerDropOffPointId"],
  });

export type ShippingDispatch = z.infer<typeof shippingDispatchSchema>;

export type ShippingSettings = { sender: ShippingSender; dispatch: ShippingDispatch };
