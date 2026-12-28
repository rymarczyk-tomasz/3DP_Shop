// Shipping modules mark the errors after which certainly no parcel was ordered or paid for. Every
// other error of createShipment() is unclear: the answer got lost, but the parcel may exist. A
// mark and not an error class, so the caller still sees the module's own error.
const notOrdered = new WeakSet<Error>();

export function markNotOrdered(error: unknown): void {
  if (error instanceof Error) notOrdered.add(error);
}

export function isNotOrdered(error: unknown): boolean {
  return error instanceof Error && notOrdered.has(error);
}
