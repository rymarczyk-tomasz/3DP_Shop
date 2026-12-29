import type { Prisma } from "@/generated/prisma/client";
import { InvoiceKind, InvoiceStatus, KsefStatus } from "@/generated/prisma/enums";
import { readStoredBuyer } from "@/lib/invoices/buyer";
import { getInvoiceProvider } from "@/lib/invoices/registry";
import { invoiceRequestBlock } from "@/lib/invoices/request";
import { isFinal } from "@/lib/invoices/state";
import { asInvoiceProblem } from "@/lib/invoices/types";
import type { AdminInvoices } from "@/lib/types/admin-invoices";

export const adminInvoicesSelect = {
  status: true,
  anonymizedAt: true,
  wantsInvoice: true,
  invoiceData: true,
  invoices: {
    orderBy: { sequence: "asc" },
    select: {
      id: true,
      kind: true,
      status: true,
      number: true,
      issuedAt: true,
      requestedAt: true,
      problem: true,
      ksefStatus: true,
      ksefNumber: true,
    },
  },
} satisfies Prisma.OrderSelect;

type OrderWithInvoices = Prisma.OrderGetPayload<{ select: typeof adminInvoicesSelect }>;

// The section "Faktury" of an order.
export function toAdminInvoices(order: OrderWithInvoices): AdminInvoices {
  const configured = getInvoiceProvider() !== null;
  const block = invoiceRequestBlock(order);
  const buyer = readStoredBuyer(order);
  const { street = "", postalCode = "", city = "" } = buyer?.address ?? {};
  return {
    documents: order.invoices.map(({ requestedAt, ...invoice }, index) => {
      const isCorrection = invoice.kind === InvoiceKind.CORRECTION;
      const waitsForEarlier =
        isCorrection &&
        invoice.status === InvoiceStatus.PENDING &&
        order.invoices.slice(0, index).some((earlier) => !isFinal(earlier));
      const failed = invoice.status === InvoiceStatus.FAILED;
      const pending = invoice.status === InvoiceStatus.PENDING;
      return {
        ...invoice,
        problem: asInvoiceProblem(invoice.problem),
        waitsForEarlier,
        // An invoice that was not sent yet is issued with "Wystaw fakturę" instead.
        canRetry:
          configured &&
          !waitsForEarlier &&
          (isCorrection ? failed || pending : pending && requestedAt !== null),
        canRefresh:
          configured &&
          invoice.status === InvoiceStatus.ISSUED &&
          (!isFinal(invoice) || invoice.ksefStatus === KsefStatus.OFFLINE),
      };
    }),
    form:
      block === null
        ? {
            nip: buyer?.nip ?? "",
            companyName: buyer?.companyName ?? "",
            address: { street, postalCode, city },
          }
        : null,
    notConfigured: order.wantsInvoice && block === "invoice_unavailable",
  };
}
