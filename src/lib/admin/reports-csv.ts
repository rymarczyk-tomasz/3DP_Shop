import { adminReportsContent } from "@/content/pl/admin-reports";
import { salesByCode, salesByDay, salesByProduct } from "@/lib/admin/sales";
import { netSalesOf } from "@/lib/admin/sales-figures";
import { csvAmount, csvFile, csvLine, csvText } from "@/lib/csv";
import type { ReportKind, ReportPeriod } from "@/lib/types/admin-reports";

// The reports as files, without the limit of rows the page has. They hold sums only, no customer.

const { export: content } = adminReportsContent;

const linesOf: Record<ReportKind, (period: ReportPeriod) => Promise<string[]>> = {
  sales: async (period) =>
    (await salesByDay(period)).map((sales) =>
      csvLine([
        sales.day,
        String(sales.orders),
        csvAmount(sales.itemsGross),
        csvAmount(sales.codeDiscountGross),
        csvAmount(sales.bundleDiscountGross),
        csvAmount(sales.shippingGross),
        csvAmount(sales.soldGross),
        csvAmount(sales.refundedItemsGross),
        csvAmount(sales.refundedShippingGross),
        csvAmount(netSalesOf(sales)),
      ]),
    ),
  products: async (period) =>
    (await salesByProduct(period)).map((product) =>
      csvLine([
        csvText(product.name),
        csvText(product.sku),
        String(product.soldUnits),
        String(product.refundedUnits),
        csvAmount(product.soldGross),
        csvAmount(product.refundedGross),
        csvAmount(product.soldGross - product.refundedGross),
      ]),
    ),
  codes: async (period) =>
    (await salesByCode(period)).map((row) =>
      csvLine([
        csvText(row.code ?? content.noCode),
        String(row.orders),
        csvAmount(row.discountGross),
        csvAmount(row.soldGross),
        csvAmount(row.refundedGross),
        csvAmount(row.soldGross - row.refundedGross),
      ]),
    ),
};

export async function buildReportCsv(
  report: ReportKind,
  period: ReportPeriod,
): Promise<{ csv: string; rows: number }> {
  const lines = await linesOf[report](period);
  return { csv: csvFile(content.columns[report], lines), rows: lines.length };
}
