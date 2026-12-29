import { averageBasketOf, netSalesOf, totalSales } from "@/lib/admin/sales-figures";
import type { SalesSummary, ToPrintRow } from "@/lib/types/admin";
import type { DaySales, ReportPeriod } from "@/lib/types/admin-reports";
import { lastDays } from "@/lib/warsaw-day";

// Pure calculations of the admin dashboard (docs/DESIGN.md, section 7).

export const salesWindowDays = 30;
export const chartDays = 14;

// Whole Polish calendar days, today included: the last 30 days and the 30 before them. Not
// 60 × 24 hours, which would cut a day in half and drift across a clock change.
export const dashboardPeriod = (now: Date): ReportPeriod => lastDays(now, 2 * salesWindowDays);

// The days of dashboardPeriod().
export function salesSummary(days: readonly DaySales[]): SalesSummary {
  const current = totalSales(days.slice(salesWindowDays));
  const currentGross = netSalesOf(current);
  const previousGross = netSalesOf(totalSales(days.slice(0, salesWindowDays)));
  return {
    currentGross,
    previousGross,
    changePercent:
      previousGross > 0 ? Math.round(((currentGross - previousGross) * 100) / previousGross) : null,
    orderCount: current.orders,
    averageBasketGross: averageBasketOf(current),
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
