import { sumGrosze } from "@/lib/money";
import type { DailySales, SalesSummary, ToPrintRow } from "@/lib/types/admin";
import { lastDayKeys, warsawDayKey, warsawDayStart } from "@/lib/warsaw-day";

// Pure calculations of the admin dashboard (docs/DESIGN.md, section 7).

export const salesWindowDays = 30;
export const chartDays = 14;

// The sales windows are whole Polish calendar days, today included: the last 30 days and the 30
// before them. Not 30 × 24 hours, which would cut a day in half and drift across a clock change.
export function salesWindowStarts(now: Date): { current: Date; previous: Date } {
  const days = lastDayKeys(now, 2 * salesWindowDays);
  return {
    previous: warsawDayStart(days[0] as string),
    current: warsawDayStart(days[salesWindowDays] as string),
  };
}

// Money in (a paid order) is positive, money out (a refund) negative.
export type MoneyMovement = { at: Date; gross: number };

export function dailySales(
  movements: readonly MoneyMovement[],
  now: Date,
  days = chartDays,
): DailySales[] {
  const totals = new Map(lastDayKeys(now, days).map((day) => [day, 0]));
  for (const { at, gross } of movements) {
    const day = warsawDayKey(at);
    const total = totals.get(day);
    if (total !== undefined) totals.set(day, total + gross);
  }
  return [...totals].map(([day, gross]) => ({ day, gross }));
}

function inWindow(at: Date, from: number, to: number): boolean {
  return at.getTime() >= from && at.getTime() < to;
}

// Sales are paid orders minus refunds, by the Polish day the money moved. The average basket is what
// customers paid per order, before refunds.
export function salesSummary(
  paidOrders: readonly MoneyMovement[],
  refunds: readonly MoneyMovement[],
  now: Date,
): SalesSummary {
  const end = now.getTime();
  const windows = salesWindowStarts(now);
  const start = windows.current.getTime();
  const previousStart = windows.previous.getTime();
  const net = (from: number, to: number) =>
    sumGrosze(paidOrders.filter(({ at }) => inWindow(at, from, to)).map(({ gross }) => gross)) -
    sumGrosze(refunds.filter(({ at }) => inWindow(at, from, to)).map(({ gross }) => gross));

  const current = paidOrders.filter(({ at }) => inWindow(at, start, end));
  const paidGross = sumGrosze(current.map(({ gross }) => gross));
  const currentGross = net(start, end);
  const previousGross = net(previousStart, start);
  return {
    currentGross,
    previousGross,
    changePercent:
      previousGross > 0 ? Math.round(((currentGross - previousGross) * 100) / previousGross) : null,
    orderCount: current.length,
    // Half-up to a grosz, on whole numbers.
    averageBasketGross:
      current.length > 0 ? Math.floor((2 * paidGross + current.length) / (2 * current.length)) : 0,
  };
}

// Units to print per product, most first. Grouped by the SKU of the order snapshot, so a deleted
// or renamed product stays on the list; the name comes from the newest order.
export function toPrintRows(items: readonly { sku: string; name: string; quantity: number }[]): {
  total: number;
  rows: ToPrintRow[];
} {
  const bySku = new Map<string, ToPrintRow>();
  for (const { sku, name, quantity } of items) {
    const row = bySku.get(sku);
    if (row) row.quantity += quantity;
    else bySku.set(sku, { sku, name, quantity });
  }
  const rows = [...bySku.values()].sort(
    (a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "pl"),
  );
  return { total: rows.reduce((total, row) => total + row.quantity, 0), rows };
}

// "Marek Wiśniewski" → "Marek W.", so a glance at the dashboard does not show full names.
export function shortCustomerName(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/).filter(Boolean);
  if (!first) return "";
  const last = rest.at(-1);
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first;
}
