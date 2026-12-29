import type {
  CodeSales,
  DaySales,
  ProductSales,
  ReportPeriod,
  SalesFigures,
} from "@/lib/types/admin-reports";
import { addDays, daysBetween } from "@/lib/warsaw-day";

// Pure calculations over the sums of src/lib/admin/sales.ts.

const figures = [
  "orders",
  "itemsGross",
  "codeDiscountGross",
  "bundleDiscountGross",
  "shippingGross",
  "soldGross",
  "refundedItemsGross",
  "refundedShippingGross",
] as const satisfies readonly (keyof SalesFigures)[];

// Adds up the named columns of the rows.
export function sumColumns<Column extends string>(
  rows: readonly Record<Column, number>[],
  columns: readonly Column[],
): Record<Column, number> {
  return Object.fromEntries(
    columns.map((column) => [column, rows.reduce((sum, row) => sum + row[column], 0)]),
  ) as Record<Column, number>;
}

export const totalSales = (days: readonly DaySales[]): SalesFigures => sumColumns(days, figures);

export const totalOfProducts = (rows: readonly ProductSales[]) =>
  sumColumns(rows, ["soldUnits", "refundedUnits", "soldGross", "refundedGross"]);

export const totalOfCodes = (rows: readonly CodeSales[]) =>
  sumColumns(rows, ["orders", "discountGross", "soldGross", "refundedGross"]);

export const refundedGrossOf = (sales: SalesFigures): number =>
  sales.refundedItemsGross + sales.refundedShippingGross;

// The sales as the panel shows them: after refunds. Below zero when more went back than came in.
export const netSalesOf = (sales: SalesFigures): number => sales.soldGross - refundedGrossOf(sales);

// What customers paid per order, before refunds. Half-up to a grosz, on whole numbers.
export function averageBasketOf({ orders, soldGross }: SalesFigures): number {
  return orders > 0 ? Math.floor((2 * soldGross + orders) / (2 * orders)) : 0;
}

export type ChartStep = "day" | "week" | "month";

// As many bars as fit a phone: at most 31 days, 27 weeks or 37 months.
export function chartStepOf({ from, to }: ReportPeriod): ChartStep {
  const days = daysBetween(from, to) + 1;
  if (days <= 31) return "day";
  return days <= 182 ? "week" : "month";
}

const mondayOf = (day: string) => addDays(day, -((new Date(day).getUTCDay() + 6) % 7));

const keyOf: Record<ChartStep, (day: string) => string> = {
  day: (day) => day,
  week: mondayOf,
  month: (day) => day.slice(0, 7),
};

// The bars of the chart. The first and the last may be shorter than the others, because they hold
// only the days of the period.
export function salesBySteps(
  days: readonly DaySales[],
  step: ChartStep,
): (ReportPeriod & { gross: number })[] {
  const steps = new Map<string, ReportPeriod & { gross: number }>();
  for (const sales of days) {
    const { day } = sales;
    const key = keyOf[step](day);
    const { from, gross } = steps.get(key) ?? { from: day, gross: 0 };
    steps.set(key, { from, to: day, gross: gross + netSalesOf(sales) });
  }
  return [...steps.values()];
}
