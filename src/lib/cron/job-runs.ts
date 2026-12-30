import { cronJobNames, type CronJobName } from "@/lib/cron/job-names";
import { db } from "@/lib/db";

const hour = 60 * 60 * 1000;

// How long a job may go without a successful run. Far longer than its schedule
// (scripts/cron-scheduler.mts), so a deployment or one slow operator raises no alarm.
export const maxJobSilenceMs: Record<CronJobName, number> = {
  "revalidate-prices": hour,
  "expire-unpaid-orders": hour,
  "reconcile-payments": hour,
  "retry-post-payment": 2 * hour,
  "send-alerts": 2 * hour,
  "sync-shipments": 7 * hour,
  "request-reviews": 4 * hour,
  retention: 30 * hour,
  "refresh-integration-tokens": 30 * hour,
};

// Called by the route after a run without an error. The other jobs get a row too, so one that
// never runs is noticed as well.
export async function recordJobRun(job: CronJobName, now: Date): Promise<void> {
  await db.jobRun.createMany({
    data: cronJobNames.map((name) => ({ job: name, createdAt: now })),
    skipDuplicates: true,
  });
  await db.jobRun.update({ where: { job }, data: { lastSuccessAt: now } });
}

export type StaleJobs =
  // Not one job has ever run: the scheduler was never started.
  { neverStarted: boolean; jobs: { job: CronJobName; lastSuccessAt: Date | null }[] };

export async function findStaleJobs(now = new Date()): Promise<StaleJobs> {
  // The table also has the row of the backup (src/lib/alerts/backup.ts).
  const rows = await db.jobRun.findMany({ where: { job: { in: [...cronJobNames] } } });
  if (rows.length === 0) return { neverStarted: true, jobs: [] };
  const byName = new Map(rows.map((row) => [row.job, row]));
  return {
    neverStarted: false,
    jobs: cronJobNames.flatMap((job) => {
      const row = byName.get(job);
      // Added by a new version; the next run of any job starts its clock.
      if (!row) return [];
      const last = row.lastSuccessAt ?? row.createdAt;
      return now.getTime() - last.getTime() > maxJobSilenceMs[job]
        ? [{ job, lastSuccessAt: row.lastSuccessAt }]
        : [];
    }),
  };
}
