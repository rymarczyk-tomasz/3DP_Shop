import { CardHeading, CardNumber, CardRow, CardTable } from "@/components/admin/CardTable";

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
  total: SalesTableRow;
};

// What was sold, by product or by discount code, with the totals at the bottom.
export function SalesTable({ caption, columns, rows, total }: SalesTableProps) {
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
    <CardTable caption={caption} columns={columns} align="numbers" footer={renderRow(total)}>
      {rows.map(renderRow)}
    </CardTable>
  );
}
