// Shipping modules mark the errors after which certainly no parcel was ordered or paid for. Every
// other error of createShipment() is unclear: the answer got lost, but the parcel may exist. A
// mark and not an error class, so the caller still sees the module's own error.
//
// "request": this call ordered nothing, but an earlier one with the same attemptKey may have.
// "attempt": the broker refused the attempt itself, so no call with its key ordered anything.
export type NotOrderedScope = "request" | "attempt";

const notOrdered = new WeakMap<Error, NotOrderedScope>();

export function markNotOrdered(error: unknown, scope: NotOrderedScope): void {
  if (error instanceof Error) notOrdered.set(error, scope);
}

export function notOrderedScope(error: unknown): NotOrderedScope | null {
  return (error instanceof Error && notOrdered.get(error)) || null;
}
