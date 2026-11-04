import { z } from "zod";
import { checkoutContent } from "@/content/pl/checkout";
import { ParcelSize, ShipmentStatus, ShippingCarrier } from "@/generated/prisma/enums";
import type { PickupPoint } from "@/lib/shipping/types";

// Translation between our types and Furgonetka's (docs/FURGONETKA.md, "Sprawdzone na naszym
// koncie sandbox"). One `inpost` contract serves both the locker (with a point) and the courier.

export type FurgonetkaService = "inpost" | "dpd";

export const serviceByCarrier: Record<ShippingCarrier, FurgonetkaService> = {
  [ShippingCarrier.INPOST_LOCKER]: "inpost",
  [ShippingCarrier.INPOST_COURIER]: "inpost",
  [ShippingCarrier.DPD]: "dpd",
};

export const carriersByService: Record<FurgonetkaService, readonly ShippingCarrier[]> = {
  inpost: [ShippingCarrier.INPOST_LOCKER, ShippingCarrier.INPOST_COURIER],
  dpd: [ShippingCarrier.DPD],
};

// InPost locker sizes in cm, also used for couriers so a parcel fits either way.
export const parcelDimensions: Record<
  ParcelSize,
  { width: number; depth: number; height: number }
> = {
  [ParcelSize.A]: { width: 38, depth: 64, height: 8 },
  [ParcelSize.B]: { width: 38, depth: 64, height: 19 },
  [ParcelSize.C]: { width: 38, depth: 64, height: 41 },
};

// Furgonetka's normalised tracking states.
const statusByState: Record<string, ShipmentStatus> = {
  waiting: ShipmentStatus.CREATED,
  ordered: ShipmentStatus.CREATED,
  collected: ShipmentStatus.IN_TRANSIT,
  transit: ShipmentStatus.IN_TRANSIT,
  "ready-for-transport": ShipmentStatus.IN_TRANSIT,
  delivery: ShipmentStatus.IN_TRANSIT,
  "waiting-for-receiver": ShipmentStatus.READY_FOR_PICKUP,
  delivered: ShipmentStatus.DELIVERED,
  returned: ShipmentStatus.RETURNED,
  "collect-problem": ShipmentStatus.EXCEPTION,
  "delivery-problem": ShipmentStatus.EXCEPTION,
  "unexpected-situation": ShipmentStatus.EXCEPTION,
  canceled: ShipmentStatus.EXCEPTION,
};

// An unknown state is new to us, not a problem with the parcel: it reads as in transit.
export function mapTrackingState(state: string): ShipmentStatus {
  return statusByState[state] ?? ShipmentStatus.IN_TRANSIT;
}

// The carrier's public tracking page, which the customer knows from other shops.
export function trackingUrlFor(service: FurgonetkaService, trackingNumber: string): string {
  const number = encodeURIComponent(trackingNumber);
  return service === "dpd"
    ? `https://tracktrace.dpd.com.pl/parcelDetails?typ=1&p1=${number}`
    : `https://inpost.pl/sledzenie-przesylek?number=${number}`;
}

const dayHoursSchema = z.object({ start_hour: z.string(), end_hour: z.string() }).nullable();

const openingHoursSchema = z
  .object({
    monday: dayHoursSchema.optional(),
    tuesday: dayHoursSchema.optional(),
    wednesday: dayHoursSchema.optional(),
    thursday: dayHoursSchema.optional(),
    friday: dayHoursSchema.optional(),
    saturday: dayHoursSchema.optional(),
    sunday: dayHoursSchema.optional(),
  })
  .nullable()
  .catch(null);

export const pointSchema = z.object({
  code: z.string().min(1),
  name: z.string(),
  type: z.string().catch(""),
  active: z.boolean().catch(false),
  is_delivery_point: z.boolean().catch(false),
  service_type: z.string().nullable().catch(null),
  address: z.object({
    street: z.string().catch(""),
    house_number: z.string().nullable().catch(null),
    postcode: z.string().catch(""),
    city: z.string().catch(""),
  }),
  opening_hours: openingHoursSchema,
});

export type FurgonetkaPoint = z.infer<typeof pointSchema>;

type Hours = z.infer<typeof dayHoursSchema> | undefined;

const hoursText = (hours: Hours) =>
  hours ? `${hours.start_hour}–${hours.end_hour}` : checkoutContent.pickupHours.closed;

export function formatOpeningHours(
  openingHours: FurgonetkaPoint["opening_hours"],
): string | undefined {
  if (!openingHours) {
    return undefined;
  }
  const text = checkoutContent.pickupHours;
  const week = [
    openingHours.monday,
    openingHours.tuesday,
    openingHours.wednesday,
    openingHours.thursday,
    openingHours.friday,
    openingHours.saturday,
    openingHours.sunday,
  ];
  const allDay = (hours: Hours) => hours?.start_hour === "00:00" && hours.end_hour >= "23:45";
  if (week.every(allDay)) {
    return text.allDay;
  }
  const texts = week.map(hoursText);
  if (texts.every((value) => value === texts[0])) {
    return text.daily(texts[0]!);
  }
  if (texts.slice(0, 5).every((value) => value === texts[0])) {
    return `${text.weekdays} ${texts[0]}, ${text.saturday} ${texts[5]}, ${text.sunday} ${texts[6]}`;
  }
  return undefined;
}

export function toPickupPoint(point: FurgonetkaPoint): PickupPoint {
  const { street, house_number: houseNumber, postcode, city } = point.address;
  const openingHours = formatOpeningHours(point.opening_hours);
  return {
    id: point.code,
    name: point.name,
    address: {
      street: houseNumber ? `${street} ${houseNumber}` : street,
      postalCode: postcode,
      city,
      country: "PL",
    },
    ...(openingHours ? { openingHours } : {}),
  };
}

// The "Paczkomat" method takes lockers only, not InPost's staffed PaczkoPunkt counters.
export function isUsableLocker(point: FurgonetkaPoint): boolean {
  return point.active && point.is_delivery_point && point.service_type === "parcel_machine";
}
