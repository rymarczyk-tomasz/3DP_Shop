import { SectionCard } from "@/components/ui/SectionCard";
import { adminReportsContent } from "@/content/pl/admin-reports";
import { totalOfProducts } from "@/lib/admin/sales-figures";
import { formatPLN } from "@/lib/money";
import type { ProductSales, ReportPeriod } from "@/lib/types/admin-reports";
import { ExportReportButton } from "./ExportReportButton";
import { SalesTable } from "./SalesTable";

const { products: content } = adminReportsContent;

const shownProducts = 50;

type Sums = ReturnType<typeof totalOfProducts>;

const numbersOf = ({ soldUnits, refundedUnits, soldGross, refundedGross }: Sums) => [
  String(soldUnits),
  String(refundedUnits),
  formatPLN(soldGross),
  formatPLN(refundedGross),
  formatPLN(soldGross - refundedGross),
];

type ProductReportProps = {
  products: readonly ProductSales[];
  period: ReportPeriod;
  // After refunds, for the line that leads from the products to all the sales.
  shippingGross: number;
  salesGross: number;
};

export function ProductReport({ products, period, shippingGross, salesGross }: ProductReportProps) {
  const total = totalOfProducts(products);
  return (
    <SectionCard
      title={content.title}
      aside={<ExportReportButton report="products" period={period} />}
    >
      {products.length === 0 ? (
        <p className="text-muted">{content.empty}</p>
      ) : (
        <SalesTable
          caption={content.caption}
          columns={content.columns}
          rows={products.slice(0, shownProducts).map((product) => ({
            key: product.key,
            name: product.name,
            detail: product.sku,
            numbers: numbersOf(product),
          }))}
          total={{ key: "total", name: content.total, numbers: numbersOf(total) }}
        />
      )}
      {products.length > shownProducts && (
        <p className="text-sm text-muted">{content.limited(shownProducts, products.length)}</p>
      )}
      <p className="text-sm text-muted">
        {content.reconciliation(
          formatPLN(total.soldGross - total.refundedGross),
          formatPLN(shippingGross),
          formatPLN(salesGross),
        )}
      </p>
    </SectionCard>
  );
}
