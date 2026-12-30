import { describe, expect, it } from "vitest";
import { cronJobNames } from "@/lib/cron/job-names";
import { dueJobs, schedule } from "../../scripts/cron-scheduler.mjs";

const minute = 60_000;

function runsBetween(from: string, to: string): Record<string, string[]> {
  const runs: Record<string, string[]> = {};
  for (let time = Date.parse(from); time < Date.parse(to); time += minute) {
    for (const job of dueJobs(new Date(time))) {
      (runs[job] ??= []).push(new Date(time).toISOString());
    }
  }
  return runs;
}

describe("cron schedule", () => {
  it("runs every job of the API and no other", () => {
    expect(Object.keys(schedule).sort()).toEqual([...cronJobNames].sort());
  });

  it("runs each job as often as docs/ARCHITECTURE.md says", () => {
    // One day in Poland, in summer time.
    const runs = runsBetween("2027-06-30T22:00:00Z", "2027-07-01T22:00:00Z");
    const counts = Object.fromEntries(Object.entries(runs).map(([job, at]) => [job, at.length]));
    expect(counts).toEqual({
      "revalidate-prices": 288,
      "expire-unpaid-orders": 288,
      "reconcile-payments": 288,
      "retry-post-payment": 96,
      "send-alerts": 96,
      "sync-shipments": 12,
      "request-reviews": 24,
      retention: 1,
      "refresh-integration-tokens": 1,
    });
  });

  it("keeps the daily jobs at the Polish hour in winter and in summer", () => {
    expect(runsBetween("2027-01-14T23:00:00Z", "2027-01-15T23:00:00Z").retention).toEqual([
      "2027-01-15T02:40:00.000Z",
    ]);
    expect(runsBetween("2027-06-30T22:00:00Z", "2027-07-01T22:00:00Z").retention).toEqual([
      "2027-07-01T01:40:00.000Z",
    ]);
  });

  it.each([
    ["spring", "2027-03-27T23:00:00Z", "2027-03-28T22:00:00Z"],
    ["autumn", "2027-10-30T22:00:00Z", "2027-10-31T23:00:00Z"],
  ])("runs the daily jobs once on the day of the clock change in %s", (_, from, to) => {
    const runs = runsBetween(from, to);
    expect(runs.retention).toHaveLength(1);
    expect(runs["refresh-integration-tokens"]).toHaveLength(1);
  });

  it("looks at prices in the first minute of the day, when promotions start", () => {
    expect(dueJobs(new Date("2027-06-30T22:00:00Z"))).toContain("revalidate-prices");
  });
});
