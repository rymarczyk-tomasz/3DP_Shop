import type { AlertKind } from "@/lib/alerts/kinds";
import { db } from "@/lib/db";

// The state of each kind of failure. Reporting never throws and never holds up what failed: an
// alert that cannot be saved is only logged.

async function safely(kind: AlertKind, save: () => Promise<unknown>): Promise<void> {
  try {
    await save();
  } catch (error) {
    console.error(`[alert] ${kind} not saved`, error instanceof Error ? error.name : "unknown");
  }
}

export function reportProblem(kind: AlertKind, now = new Date()): Promise<void> {
  return safely(
    kind,
    // One statement, so parallel failures neither collide nor open the alert twice.
    () => db.$executeRaw`
      INSERT INTO "ShopAlert" ("kind", "openedAt", "lastSeenAt") VALUES (${kind}, ${now}, ${now})
      ON CONFLICT ("kind") DO UPDATE SET
        "openedAt" = CASE WHEN "ShopAlert"."resolvedAt" IS NULL
          THEN "ShopAlert"."openedAt" ELSE ${now} END,
        "lastSeenAt" = ${now},
        "resolvedAt" = NULL`,
  );
}

// `quietMs`: only when nothing failed for that long. For a success that proves just a part, such as
// a payment that can be checked while no new one can be started.
export function reportRecovery(kind: AlertKind, now = new Date(), quietMs = 0): Promise<void> {
  return safely(kind, () =>
    db.shopAlert.updateMany({
      where: {
        kind,
        resolvedAt: null,
        ...(quietMs > 0 ? { lastSeenAt: { lte: new Date(now.getTime() - quietMs) } } : {}),
      },
      data: { resolvedAt: now },
    }),
  );
}

const day = 24 * 60 * 60 * 1000;

// Whether the owner already got an e-mail about this failure today, so that one about a single
// order would only repeat it.
export async function isAlertSent(kind: AlertKind, now = new Date()): Promise<boolean> {
  const sent = await db.shopAlert.count({
    where: { kind, resolvedAt: null, sentAt: { gt: new Date(now.getTime() - day) } },
  });
  return sent > 0;
}

// Takes the e-mail of today for an open alert: false when it went out within a day, or nothing has
// failed since. The time of the previous one comes back when the sending fails.
export async function claimAlertEmail(
  kind: AlertKind,
  now: Date,
): Promise<{ release: () => Promise<void> } | null> {
  const alert = await db.shopAlert.findUnique({ where: { kind } });
  if (!alert || alert.resolvedAt) return null;
  const { sentAt, lastSeenAt } = alert;
  if (sentAt && (sentAt.getTime() > now.getTime() - day || lastSeenAt <= sentAt)) return null;
  const { count } = await db.shopAlert.updateMany({
    where: { kind, sentAt, resolvedAt: null },
    data: { sentAt: now },
  });
  if (count === 0) return null;
  return {
    release: async () => {
      await db.shopAlert.updateMany({ where: { kind, sentAt: now }, data: { sentAt } });
    },
  };
}
