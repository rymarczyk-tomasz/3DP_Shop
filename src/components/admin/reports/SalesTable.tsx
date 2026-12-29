import { CardHeading, CardNumber, CardRow, CardTable } from "@/components/admin/CardTable";
import { adminReportsContent } from "@/content/pl/admin-reports";

const shownRows = 50;

export type SalesTableRow = {
  key: string;
  name: string;
  // The small line under the name.
  detail?: string;
  // One for each column after the first.
  numbers: readonly string[];
};

type SalesTableProps = {
  caption: string;
  columns: readonly string[];
  rows: readonly SalesTableRow[];
  // Always shown whole, the totals last.
  footer: readonly SalesTableRow[];
};

// What was sold, by product or by discount code, with the totals at the bottom.
export function SalesTable({ caption, columns, rows, footer }: SalesTableProps) {
  const renderRow = ({ key, name, detail, numbers }: SalesTableRow) => (
    <CardRow key={key}>
      <CardHeading name={name}>{detail}</CardHeading>
      {numbers.map((number, index) => {
        const column = columns[index + 1] ?? "";
        return (
          <CardNumber key={column} column={column}>
            {number}
          </CardNumber>
        );
      })}
    </CardRow>
  );
  return (
    <>
      <CardTable caption={caption} columns={columns} align="numbers" footer={footer.map(renderRow)}>
        {rows.slice(0, shownRows).map(renderRow)}
      </CardTable>
      {rows.length > shownRows && (
        <p className="text-sm text-muted">{adminReportsContent.limited(shownRows, rows.length)}</p>
      )}
    </>
  );
}
