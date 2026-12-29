import { groszeToDecimal } from "@/lib/money";

// CSV files for a spreadsheet, shared by the exports of the panel.

// Polish Excel splits columns on a semicolon and reads UTF-8 only with a byte order mark.
const separator = ";";
const byteOrderMark = "\uFEFF";
const lineEnd = "\r\n";

// Text somebody typed. A spreadsheet runs a cell that begins with one of these characters as a
// formula, so an apostrophe turns it back into text.
export function csvText(value: string): string {
  const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const csvAmount = (grosze: number): string => groszeToDecimal(grosze).replace(".", ",");

// The cells are ready: text through csvText(), money through csvAmount().
export const csvLine = (cells: readonly string[]): string => cells.join(separator);

export function csvFile(columns: readonly string[], lines: readonly string[]): string {
  return byteOrderMark + [csvLine(columns.map(csvText)), ...lines].join(lineEnd) + lineEnd;
}
