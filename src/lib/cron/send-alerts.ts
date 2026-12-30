import { NotificationStatus } from "@/generated/prisma/enums";
import { checkBackup } from "@/lib/alerts/backup";
import { givenUpWhere } from "@/lib/alerts/current";
import { alertKinds, type AlertKind } from "@/lib/alerts/kinds";
import { sendAlert } from "@/lib/alerts/send";
import { isAlertSent, reportProblem, reportRecovery } from "@/lib/alerts/store";
import { accessNeedsOwner, reauthWarningMs } from "@/lib/cron/integration-tokens";
import { findStaleJobs } from "@/lib/cron/job-runs";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { furgonetkaTokenStore } from "@/lib/integrations/furgonetka";
import type { TokenStore } from "@/lib/integrations/token-store";

const day = 24 * 60 * 60 * 1000;

const report = (kind: AlertKind, failing: boolean, now: Date) =>
  failing ? reportProblem(kind, now) : reportRecovery(kind, now);

// Jobs that stopped one by one. When all of them did, this one did too, and only the dashboard and
// the uptime monitor can tell.
async function checkJobs(now: Date) {
  // The very first run comes before any other job has had its turn.
  const { neverStarted, jobs } = await findStaleJobs(now);
  if (!neverStarted) await report("jobs", jobs.length > 0, now);
}

async function checkUndelivered(now: Date) {
  const newest = await db.notification.findFirst({
    where: givenUpWhere(now),
    orderBy: { updatedAt: "desc" },
    select: { updatedAt: true },
  });
  // Seen when the last one gave up, so the same e-mails are not reported every day.
  await report("undelivered_emails", newest !== null, newest?.updatedAt ?? now);
}

async function checkShipping(now: Date, store: TokenStore) {
  const status = await store.status();
  if (status && accessNeedsOwner(status, now)) return reportProblem("shipping", now);
  // Close to the end refresh-integration-tokens decides.
  const nearEnd =
    status !== null && status.refreshExpiresAt.getTime() - now.getTime() <= reauthWarningMs;
  if (!nearEnd) await reportRecovery("shipping", now);
}

// Nothing says that somebody stopped guessing, so a quiet day does.
async function checkSignIns(now: Date) {
  await reportRecovery("admin_sign_in", now, day);
}

// Only a sent e-mail proves that the server works again. After the one of today a sign-in to it has
// to do, unless messages wait: the server may let the shop in and refuse them all, so the retry job
// has to get one through first.
async function checkMailServer(now: Date) {
  const open = await db.shopAlert.count({
    where: { kind: "email" satisfies AlertKind, resolvedAt: null },
  });
  if (open === 0) return;
  if (!(await isAlertSent("email", now))) {
    // The mailer closes the alert when this one goes out.
    await sendAlert("email", now);
    return;
  }
  const waiting = await db.notification.count({
    where: {
      status: NotificationStatus.FAILED,
      updatedAt: { gt: new Date(now.getTime() - day) },
    },
  });
  if (waiting > 0) return;
  try {
    await mailer.verify();
  } catch {
    return;
  }
  await reportRecovery("email", now);
}

// Cron job send-alerts (docs/ARCHITECTURE.md, section 9): looks for failures that nobody reports by
// themselves and e-mails the owner about every open one. One part that fails stops no other.
export async function sendAlerts(
  now: Date,
  { store = furgonetkaTokenStore() }: { store?: TokenStore } = {},
): Promise<Record<string, number>> {
  let failed = 0;
  const parts = [
    checkMailServer,
    checkJobs,
    checkUndelivered,
    () => checkShipping(now, store),
    checkSignIns,
    checkBackup,
  ];
  for (const part of parts) {
    try {
      await part(now);
    } catch (error) {
      failed += 1;
      console.error("[cron] send-alerts:", error instanceof Error ? error.name : "unknown");
    }
  }
  let alerts = 0;
  for (const kind of alertKinds) {
    if (kind !== "email" && (await sendAlert(kind, now))) alerts += 1;
  }
  // Not a success: the route records none, so a check that keeps failing shows up as a stopped job.
  if (failed > 0) throw new Error(`send-alerts: ${failed} checks failed`);
  return { alerts };
}
