import type { Prisma } from "@/generated/prisma/client";
import { NotificationStatus } from "@/generated/prisma/enums";
import { isAlertKind, type AlertKind } from "@/lib/alerts/kinds";
import type { CronJobName } from "@/lib/cron/job-names";
import { findStaleJobs } from "@/lib/cron/job-runs";
import { db } from "@/lib/db";
import { stillTrueWhere } from "@/lib/notifications/orders";
import { maxNotificationAttempts } from "@/lib/notifications/retry";

const day = 24 * 60 * 60 * 1000;

// How long the panel says that something works again.
const recoveryShownMs = 3 * day;

// After this the owner has had time to act, and an address that never worked stops being news.
const givenUpShownMs = 14 * day;

// E-mails about orders that only a person can send now ("Wyślij ponownie" at the order).
export const givenUpWhere = (now: Date) =>
  ({
    ...stillTrueWhere(now),
    status: NotificationStatus.FAILED,
    attempts: { gte: maxNotificationAttempts },
    updatedAt: { gte: new Date(now.getTime() - givenUpShownMs) },
    order: { anonymizedAt: null },
  }) satisfies Prisma.NotificationWhereInput;

export type OpenAlert = { kind: AlertKind; since: Date | null };

export type ShopAlerts = {
  open: OpenAlert[];
  recovered: { kind: AlertKind; at: Date }[];
  // Behind "jobs" and "undelivered_emails".
  staleJobs: CronJobName[];
  undelivered: { orderNumbers: number[]; total: number };
};

const listedOrders = 5;

// What the dashboard shows. The jobs and the undelivered e-mails are looked up now, because a cron
// that has stopped cannot open an alert of its own.
export async function getShopAlerts(now = new Date()): Promise<ShopAlerts> {
  const [rows, stale, givenUp] = await Promise.all([
    db.shopAlert.findMany({ orderBy: { openedAt: "asc" } }),
    findStaleJobs(now),
    db.notification.findMany({
      where: givenUpWhere(now),
      orderBy: { updatedAt: "desc" },
      select: { order: { select: { number: true } } },
    }),
  ]);
  const saved = rows.flatMap((row) => (isAlertKind(row.kind) ? [{ ...row, kind: row.kind }] : []));
  const openedAt = (kind: AlertKind) =>
    saved.find((row) => row.kind === kind && !row.resolvedAt)?.openedAt ?? null;
  const jobsStopped = stale.neverStarted || stale.jobs.length > 0;
  const live: Partial<Record<AlertKind, boolean>> = {
    jobs: jobsStopped,
    undelivered_emails: givenUp.length > 0,
  };
  const orderNumbers = [...new Set(givenUp.map(({ order }) => order.number))];
  return {
    open: [
      ...Object.entries(live).flatMap(([kind, isOpen]) =>
        isOpen && isAlertKind(kind) ? [{ kind, since: openedAt(kind) }] : [],
      ),
      ...saved
        .filter(({ kind, resolvedAt }) => !resolvedAt && !(kind in live))
        .map(({ kind, openedAt: since }) => ({ kind, since })),
    ],
    recovered: saved.flatMap(({ kind, resolvedAt }) =>
      resolvedAt && !live[kind] && now.getTime() - resolvedAt.getTime() < recoveryShownMs
        ? [{ kind, at: resolvedAt }]
        : [],
    ),
    staleJobs: stale.jobs.map(({ job }) => job),
    undelivered: { orderNumbers: orderNumbers.slice(0, listedOrders), total: givenUp.length },
  };
}

// What the uptime monitor hears about too: failures the shop cannot report by e-mail, and a missing
// backup, because nobody notices one until the day it is needed.
const outsideKinds = ["email", "backup"] satisfies AlertKind[];

export async function needsOutsideAlarm(now = new Date()): Promise<boolean> {
  const [stale, open] = await Promise.all([
    findStaleJobs(now),
    db.shopAlert.count({ where: { kind: { in: outsideKinds }, resolvedAt: null } }),
  ]);
  return stale.neverStarted || stale.jobs.length > 0 || open > 0;
}
