import { InvoiceStatus, KsefStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { isDue, issueOrderInvoices } from "@/lib/invoices/issue";
import { refreshInvoice } from "@/lib/invoices/refresh";
import { runningClock } from "@/lib/running-clock";

// Like the refunds of the same job: a slow provider cannot pile runs up.
// The two halves have their own time, so a backlog of one never stops the other.
const runBudgetMs = 40 * 1000;

const minuteMs = 60 * 1000;
// A rejected document and one with a wrong total wait for the owner, an offline one for its
// transmission.
const slowCheckMs = 60 * minuteMs;
const watchedForMs = 60 * 24 * 60 * minuteMs;

// Part of the retry-post-payment job: documents that were not issued, and the news from KSeF.
export async function retryInvoices(
  now = new Date(),
): Promise<{ invoicesIssued: number; invoicesWaiting: number }> {
  const clock = runningClock(now);
  let startedAt = Date.now();
  const isOverBudget = () => Date.now() - startedAt > runBudgetMs;
  let invoicesIssued = 0;
  let invoicesWaiting = 0;

  const pending = await db.invoice.findMany({
    where: { status: InvoiceStatus.PENDING },
    orderBy: [{ lastAttemptAt: { sort: "asc", nulls: "first" } }, { sequence: "asc" }],
    select: { orderId: true, attempts: true, lastAttemptAt: true },
  });
  const orders = new Set(pending.filter((row) => isDue(row, now)).map(({ orderId }) => orderId));
  for (const orderId of orders) {
    if (isOverBudget()) break;
    const results = await issueOrderInvoices(orderId, { now: clock(), onlyDue: true });
    invoicesIssued += results.filter((result) => result === "issued").length;
  }

  startedAt = Date.now();
  const unsettled = await db.invoice.findMany({
    where: {
      status: InvoiceStatus.ISSUED,
      issuedAt: { gte: new Date(now.getTime() - watchedForMs) },
      OR: [
        { ksefStatus: KsefStatus.PROCESSING },
        {
          AND: [
            {
              OR: [
                { ksefStatus: { in: [KsefStatus.REJECTED, KsefStatus.OFFLINE] } },
                { problem: { not: null } },
              ],
            },
            {
              OR: [
                { ksefCheckedAt: null },
                { ksefCheckedAt: { lte: new Date(now.getTime() - slowCheckMs) } },
              ],
            },
          ],
        },
      ],
    },
    orderBy: { ksefCheckedAt: { sort: "asc", nulls: "first" } },
    select: { id: true, orderId: true },
  });
  for (const { id, orderId } of unsettled) {
    if (isOverBudget()) break;
    // A correction may have waited for this one.
    if ((await refreshInvoice(id, clock())) === "final") {
      const results = await issueOrderInvoices(orderId, { now: clock(), onlyDue: true });
      invoicesIssued += results.filter((result) => result === "issued").length;
    }
  }
  invoicesWaiting = await db.invoice.count({ where: { status: InvoiceStatus.PENDING } });
  return { invoicesIssued, invoicesWaiting };
}
