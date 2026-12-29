// Whose order an action is about: a signed-in owner by order number, or a guest by the token of
// the order link (src/lib/orders/authorize-order.ts checks both).
export type OrderTarget =
  { kind: "account"; orderNumber: number } | { kind: "guest"; token: string };

export type OrderAccessError = "invalid_input" | "not_found" | "rate_limited" | "unauthorized";

export type CancelOrderError =
  | OrderAccessError
  | "not_cancellable"
  | "paid_meanwhile"
  | "payment_problem"
  | "payment_check_failed"
  | "server_error";

export type CancelOrderActionResult = { ok: true } | { ok: false; error: CancelOrderError };
