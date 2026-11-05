export type AccountErrorCode =
  | "invalid_input"
  | "not_found"
  | "limit_reached"
  | "duplicate"
  | "pickup_point_not_found"
  | "rate_limited"
  | "unauthorized"
  | "server_error";

export type AccountActionResult = { ok: true } | { ok: false; error: AccountErrorCode };

export type ReorderResult =
  | { ok: true; added: number; skipped: string[]; clamped: boolean; itemCount: number }
  | { ok: false; error: AccountErrorCode };
