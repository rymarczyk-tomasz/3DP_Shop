import { SectionCard } from "@/components/ui/SectionCard";
import { SummaryRow } from "@/components/ui/SummaryRow";
import { adminReportsContent } from "@/content/pl/admin-reports";
import { netSalesOf } from "@/lib/admin/sales-figures";
import { formatPLN } from "@/lib/money";
import type { ReportPeriod, SalesFigures } from "@/lib/types/admin-reports";
import { ExportReportButton } from "./ExportReportButton";

const { breakdown: content } = adminReportsContent;

// Never "−0,00 zł".
const minus = (gross: number) => formatPLN(gross === 0 ? 0 : -gross);

const strong = (text: string) => <strong className="text-text">{text}</strong>;

// From the prices of the products to the sales after refunds, line by line.
export function SalesBreakdown({ sales, period }: { sales: SalesFigures; period: ReportPeriod }) {
  return (
    <SectionCard
      title={content.title}
      aside={<ExportReportButton report="sales" period={period} />}
    >
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
        <SummaryRow label={content.items}>{formatPLN(sales.itemsGross)}</SummaryRow>
        <SummaryRow label={content.codes}>{minus(sales.codeDiscountGross)}</SummaryRow>
        <SummaryRow label={content.bundles}>{minus(sales.bundleDiscountGross)}</SummaryRow>
        <SummaryRow label={content.shipping}>{formatPLN(sales.shippingGross)}</SummaryRow>
        <SummaryRow label={strong(content.sold)}>{strong(formatPLN(sales.soldGross))}</SummaryRow>
        <SummaryRow label={content.refundedItems}>{minus(sales.refundedItemsGross)}</SummaryRow>
        <SummaryRow label={content.refundedShipping}>
          {minus(sales.refundedShippingGross)}
        </SummaryRow>
        <SummaryRow label={strong(content.net)}>{strong(formatPLN(netSalesOf(sales)))}</SummaryRow>
      </dl>
    </SectionCard>
  );
}
