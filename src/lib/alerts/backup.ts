import { reportProblem, reportRecovery } from "@/lib/alerts/store";
import { readAppEnv } from "@/lib/app-env";
import { db } from "@/lib/db";

// The nightly backup runs in a container of its own (deploy/backup/backup.sh) and reports here
// through POST /api/cron/backup. A container that is gone reports nothing, so silence counts too.

const job = "backup";

// The backup of one night, plus the time a slow or repeated one may take.
export const maxBackupSilenceMs = 30 * 60 * 60 * 1000;

const startWatching = (now: Date) =>
  db.jobRun.createMany({ data: [{ job, createdAt: now }], skipDuplicates: true });

export async function recordBackup(ok: boolean, now = new Date()): Promise<void> {
  await startWatching(now);
  if (!ok) return reportProblem("backup", now);
  await db.jobRun.update({ where: { job }, data: { lastSuccessAt: now } });
  await reportRecovery("backup", now);
}

// Part of the job send-alerts. Production has backups from its first day; another server only once
// one has reported.
export async function checkBackup(now: Date): Promise<void> {
  if (readAppEnv() === "production") await startWatching(now);
  const row = await db.jobRun.findUnique({ where: { job } });
  if (!row) return;
  const last = row.lastSuccessAt ?? row.createdAt;
  if (now.getTime() - last.getTime() > maxBackupSilenceMs) await reportProblem("backup", now);
}
