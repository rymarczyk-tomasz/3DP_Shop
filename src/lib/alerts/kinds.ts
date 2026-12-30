// What the owner is told about when it stops working (docs/SECURITY.md, section 7). One row of
// ShopAlert and at most one e-mail a day per kind, however often it fails.
export const alertKinds = [
  // The mail server refuses e-mails, so only the panel and the uptime monitor can tell.
  "email",
  // E-mails that ran out of attempts.
  "undelivered_emails",
  // A cron job without a successful run for too long.
  "jobs",
  "payments",
  "shipping",
  "invoices",
  // No backup outside the server for too long, or the last one failed.
  "backup",
  // Many failed sign-ins to an admin account.
  "admin_sign_in",
] as const;

export type AlertKind = (typeof alertKinds)[number];

export const isAlertKind = (value: string): value is AlertKind =>
  alertKinds.some((kind) => kind === value);
