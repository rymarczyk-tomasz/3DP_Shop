export type NewsletterActionError =
  "invalid_input" | "invalid_token" | "rate_limited" | "server_error";

export type NewsletterActionResult = { ok: true } | { ok: false; error: NewsletterActionError };

// What the panel says about one customer. "unconfirmed": a guest who has not used the link yet.
export type NewsletterState = "subscribed" | "unconfirmed" | "none";
