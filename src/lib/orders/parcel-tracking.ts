export type ParcelTracking = { number: string | null; url: string | null };

// null until the carrier gave the parcel a number or a page.
export function parcelTracking(
  shipment: { trackingNumber: string | null; trackingUrl: string | null } | null,
): ParcelTracking | null {
  if (!shipment?.trackingNumber && !shipment?.trackingUrl) return null;
  return { number: shipment.trackingNumber, url: shipment.trackingUrl };
}
