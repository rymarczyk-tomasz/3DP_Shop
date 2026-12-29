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
  const rows = codes.map((row) => ({
    key: row.code ?? "",
    name: row.code ?? content.noCode,
    detail: row.freeShipping ? content.freeShipping : undefined,
    numbers: numbersOf(row),
  }));
  const total = { key: "total", name: content.total, numbers: numbersOf(totalOfCodes(codes)) };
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
            rows={rows.filter(({ key }) => key !== "")}
            // Next to the total, so it stays when the list of codes is cut.
            footer={[...rows.filter(({ key }) => key === ""), total]}
          />
          <p className="text-sm text-muted">{content.note}</p>
        </>
      ) : (
        <p className="text-muted">{content.empty}</p>
      )}
    </SectionCard>
  );
}
