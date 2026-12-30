import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { catalogTag } from "@/lib/catalog/cached";
import { productPath } from "@/lib/catalog/navigation";
import { isCronRequestAuthorized } from "@/lib/cron/auth";
import type { CronJobName } from "@/lib/cron/job-names";
import { recordJobRun } from "@/lib/cron/job-runs";
import { sendAlerts } from "@/lib/cron/send-alerts";
import { refreshIntegrationTokens } from "@/lib/cron/integration-tokens";
import { findProductsAtPriceBoundary, saveRevalidatePricesRun } from "@/lib/cron/revalidate-prices";
import { runRetention } from "@/lib/cron/retention";
import { syncShipments } from "@/lib/cron/sync-shipments";
import { retryInquiryNotices } from "@/lib/inquiries/notify";
import { retryInvoices } from "@/lib/invoices/retry";
import { retryNewsletterConfirmations } from "@/lib/newsletter/emails";
import { retryNotifications } from "@/lib/notifications/retry";
import { expireUnpaidOrders } from "@/lib/orders/expire";
import { reconcileOpenPayments } from "@/lib/orders/reconcile-payments";
import { retryRefunds } from "@/lib/orders/submit-refund";
import { requestReviews } from "@/lib/reviews/request-email";
import { runningClock } from "@/lib/running-clock";

export const runtime = "nodejs";

async function revalidatePrices(now: Date) {
  const { products } = await findProductsAtPriceBoundary(now);
  for (const product of products) {
    revalidatePath(productPath(product.slug));
  }
  if (products.length > 0) {
    // Category pages and the home page read prices from the same cached ranges.
    revalidateTag(catalogTag, "max");
  }
  await saveRevalidatePricesRun(now);
  return { revalidated: products.length };
}

async function cleanUp(now: Date) {
  const result = await runRetention(now);
  // A name taken off a published review must not stay in the cached product page.
  if (result.reviews > 0) revalidateTag(catalogTag, { expire: 0 });
  return result;
}

const jobs: Record<CronJobName, (now: Date) => Promise<Record<string, number>>> = {
  "expire-unpaid-orders": expireUnpaidOrders,
  "reconcile-payments": reconcileOpenPayments,
  "revalidate-prices": revalidatePrices,
  // Refunds, then invoices: a refund that goes through here queues a correction, and both queue
  // e-mails of their own.
  "retry-post-payment": async (now) => {
    // Each part may wait long for an operator, and the leases of the next one count from its start.
    const clock = runningClock(now);
    return {
      ...(await retryRefunds(clock())),
      ...(await retryInvoices(clock())),
      ...(await retryNotifications(clock())),
      ...(await retryInquiryNotices(clock())),
      ...(await retryNewsletterConfirmations(clock())),
    };
  },
  "send-alerts": (now) => sendAlerts(now),
  retention: cleanUp,
  "refresh-integration-tokens": (now) => refreshIntegrationTokens(now),
  "sync-shipments": syncShipments,
  "request-reviews": requestReviews,
};

// docs/ARCHITECTURE.md, section 9. Called by the cron container on the server and by
// `npm run cron -- <job>` in development.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ job: string }> },
): Promise<NextResponse> {
  if (!isCronRequestAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { job } = await params;
  const run = Object.hasOwn(jobs, job) ? jobs[job as CronJobName] : undefined;
  if (!run) {
    return NextResponse.json({ error: "unknown_job" }, { status: 404 });
  }

  const startedAt = Date.now();
  const result = await run(new Date());
  // A run that threw is not recorded, so a job that keeps failing shows up like a stopped one.
  await recordJobRun(job as CronJobName, new Date());
  console.info(`[cron] ${job} ${JSON.stringify(result)} in ${Date.now() - startedAt} ms`);
  return NextResponse.json({ job, ...result });
}
