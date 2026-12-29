import { paymentMethodLabels } from "@/content/pl/admin";
import { orderStatusLabels } from "@/content/pl/ui";
import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { csvAmount, csvLine, csvText } from "@/lib/csv";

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

// sv-SE formats as YYYY-MM-DD HH:mm, which spreadsheets recognise as a date.
const dateTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Warsaw",
  dateStyle: "short",
  timeStyle: "short",
});

export function orderCsvLine(order: CsvOrder): string {
  return csvLine([
    String(order.number),
    dateTime.format(order.createdAt),
    order.paidAt ? dateTime.format(order.paidAt) : "",
    csvText(orderStatusLabels[order.status]),
    csvText(paymentMethodLabels[order.paymentMethod]),
    csvAmount(order.itemsGross),
    csvAmount(order.discountGross),
    csvText(order.discountCode ?? ""),
    csvAmount(order.shippingGross),
    csvAmount(order.totalGross),
    csvText(order.customerName),
    order.anonymizedAt ? "" : csvText(order.email),
  ]);
}
