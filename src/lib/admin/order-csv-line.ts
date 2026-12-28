import { paymentMethodLabels } from "@/content/pl/admin";
import { orderStatusLabels } from "@/content/pl/ui";
import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { groszeToDecimal } from "@/lib/money";

// The order export. No phone and no address on purpose: a file on a disk should hold as little
// personal data as the bookkeeping needs.

export type CsvOrder = {
  number: number;
  createdAt: Date;
  paidAt: Date | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  itemsGross: number;
  discountGross: number;
  discountCode: string | null;
  shippingGross: number;
  totalGross: number;
  customerName: string;
  email: string;
  anonymizedAt: Date | null;
};

// Polish Excel splits columns on a semicolon and reads UTF-8 only with a byte order mark.
export const csvSeparator = ";";
export const byteOrderMark = "\uFEFF";
export const csvLineEnd = "\r\n";

// sv-SE formats as YYYY-MM-DD HH:mm, which spreadsheets recognise as a date.
const dateTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Warsaw",
  dateStyle: "short",
  timeStyle: "short",
});

// Text a customer typed. A spreadsheet runs a cell that begins with one of these characters as a
// formula, so an apostrophe turns it back into text.
export function csvText(value: string): string {
  const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const amount = (grosze: number) => groszeToDecimal(grosze).replace(".", ",");

export function orderCsvLine(order: CsvOrder): string {
  return [
    String(order.number),
    dateTime.format(order.createdAt),
    order.paidAt ? dateTime.format(order.paidAt) : "",
    csvText(orderStatusLabels[order.status]),
    csvText(paymentMethodLabels[order.paymentMethod]),
    amount(order.itemsGross),
    amount(order.discountGross),
    csvText(order.discountCode ?? ""),
    amount(order.shippingGross),
    amount(order.totalGross),
    csvText(order.customerName),
    order.anonymizedAt ? "" : csvText(order.email),
  ].join(csvSeparator);
}
