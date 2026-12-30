// Every job of /api/cron/[job]. scripts/cron-scheduler.mts says when each one runs, and a unit
// test compares the two lists.
export const cronJobNames = [
  "expire-unpaid-orders",
  "reconcile-payments",
  "revalidate-prices",
  "retry-post-payment",
  "send-alerts",
  "sync-shipments",
  "request-reviews",
  "refresh-integration-tokens",
  "retention",
] as const;

export type CronJobName = (typeof cronJobNames)[number];
