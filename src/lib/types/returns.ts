export type ReturnErrorCode =
  | "invalid_input"
  | "not_found"
  | "window_closed"
  | "too_many"
  | "unknown_item"
  | "already_recorded"
  | "rate_limited"
  | "unauthorized"
  | "server_error";

export type ReturnActionResult =
  { ok: true; number: number } | { ok: false; error: ReturnErrorCode };
