import type { Prisma } from "@/generated/prisma/client";
import type { InvoiceKind } from "@/generated/prisma/enums";
import { finalInvoiceWhere } from "@/lib/invoices/state";

export type CustomerInvoice = { id: string; kind: InvoiceKind; number: string | null };

// The documents of an order its customer may see, for the select of the order.
export const customerInvoices = {
  where: finalInvoiceWhere,
  orderBy: { sequence: "asc" },
  select: { id: true, kind: true, number: true },
} satisfies Prisma.Order$invoicesArgs;
