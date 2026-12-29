import { SectionCard } from "@/components/ui/SectionCard";
import { adminReportsContent } from "@/content/pl/admin-reports";
import { totalOfCodes } from "@/lib/admin/sales-figures";
import { formatPLN } from "@/lib/money";
import type { CodeSales, ReportPeriod } from "@/lib/types/admin-reports";
import { ExportReportButton } from "./ExportReportButton";
import { SalesTable } from "./SalesTable";

const { codes: content } = adminReportsContent;

type Sums = ReturnType<typeof totalOfCodes>;

const numbersOf = ({ orders, discountGross, soldGross, refundedGross }: Sums) => [
  String(orders),
  formatPLN(discountGross),
  formatPLN(soldGross),
  formatPLN(refundedGross),
  formatPLN(soldGross - refundedGross),
];

type CodeReportProps = { codes: readonly CodeSales[]; period: ReportPeriod };

export function CodeReport({ codes, period }: CodeReportProps) {
  return (
    <SectionCard
      title={content.title}
      aside={<ExportReportButton report="codes" period={period} />}
    >
      {codes.some(({ code }) => code !== null) ? (
        <>
          <SalesTable
            caption={content.caption}
            columns={content.columns}
            rows={codes.map((row) => ({
              key: row.code ?? "",
              name: row.code ?? content.noCode,
              detail: row.freeShipping ? content.freeShipping : undefined,
              numbers: numbersOf(row),
            }))}
            total={{ key: "total", name: content.total, numbers: numbersOf(totalOfCodes(codes)) }}
          />
          <p className="text-sm text-muted">{content.note}</p>
        </>
      ) : (
        <p className="text-muted">{content.empty}</p>
      )}
    </SectionCard>
  );
}
