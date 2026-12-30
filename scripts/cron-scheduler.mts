// The cron container (docker-compose.prod.yml): calls /api/cron/[job] of the app on time. Runs
// from the app image with plain Node, so it imports nothing but Node itself. The secret comes from
// the environment and goes only into the header, never into a command line or a log.
import path from "node:path";
import { pathToFileURL } from "node:url";

type Schedule =
  // Minutes since midnight, Polish time: every `every` minutes, starting at `from`.
  | { every: number; from: number }
  // Once a day at this time in Poland. Not between 2:00 and 3:00, which the change of the clocks
  // skips in spring and repeats in autumn.
  | { at: `${number}:${number}` };

// docs/ARCHITECTURE.md, section 9. Spread over the minutes, so jobs do not start together, except
// for prices: promotions change at full minutes, so that job comes first.
export const schedule: Record<string, Schedule> = {
  "revalidate-prices": { every: 5, from: 0 },
  "expire-unpaid-orders": { every: 5, from: 1 },
  "reconcile-payments": { every: 5, from: 2 },
  "retry-post-payment": { every: 15, from: 3 },
  // After the e-mails that ran out of attempts in the job above.
  "send-alerts": { every: 15, from: 8 },
  "sync-shipments": { every: 120, from: 14 },
  "request-reviews": { every: 60, from: 24 },
  retention: { at: "3:40" },
  "refresh-integration-tokens": { at: "4:20" },
};

const warsawTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function warsawMinuteOfDay(now: Date): number {
  const [hour = 0, minute = 0] = warsawTime.format(now).split(":").map(Number);
  return hour * 60 + minute;
}

export function dueJobs(now: Date): string[] {
  const minuteOfDay = warsawMinuteOfDay(now);
  return Object.entries(schedule)
    .filter(([, when]) => {
      if ("every" in when) return minuteOfDay % when.every === when.from;
      const [hour = 0, minute = 0] = when.at.split(":").map(Number);
      return minuteOfDay === hour * 60 + minute;
    })
    .map(([job]) => job);
}

const running = new Set<string>();

async function call(job: string, baseUrl: string, secret: string): Promise<void> {
  // The previous run is still waiting for an operator; the next one picks the work up.
  if (running.has(job)) {
    console.warn(`[cron] ${job} skipped: the previous run has not finished`);
    return;
  }
  running.add(job);
  try {
    const response = await fetch(`${baseUrl}/api/cron/${job}`, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(4 * 60_000),
    });
    await response.body?.cancel();
    // A successful run is logged by the app, with its counts.
    if (!response.ok) console.error(`[cron] ${job} failed with status ${response.status}`);
  } catch (error) {
    console.error(`[cron] ${job} failed: ${error instanceof Error ? error.name : "error"}`);
  } finally {
    running.delete(job);
  }
}

function start(): void {
  const secret = process.env.CRON_SECRET;
  const baseUrl = process.env.CRON_BASE_URL;
  if (!secret || !baseUrl) {
    console.error("[cron] CRON_SECRET and CRON_BASE_URL must be set");
    process.exit(1);
  }
  for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => process.exit(0));

  const tick = () => {
    const now = new Date();
    for (const job of dueJobs(now)) void call(job, baseUrl, secret);
    // Just after the next full minute, so a slow timer never skips or repeats one.
    setTimeout(tick, 60_000 - (Date.now() % 60_000) + 500);
  };
  console.info(`[cron] started, ${Object.keys(schedule).length} jobs`);
  setTimeout(tick, 60_000 - (Date.now() % 60_000) + 500);
}

const script = process.argv[1];
if (script && import.meta.url === pathToFileURL(path.resolve(script)).href) start();
