// What the owner can put right in an order, as recorded in OrderEvent and AuditLog.
export const orderCorrectionFields = [
  "name",
  "email",
  "phone",
  "address",
  "pickup_point",
  "invoice",
] as const;

export type OrderCorrectionField = (typeof orderCorrectionFields)[number];
