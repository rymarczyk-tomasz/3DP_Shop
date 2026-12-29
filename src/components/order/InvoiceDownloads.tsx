"use client";

import { DownloadButton } from "@/components/ui/DownloadButton";
import { invoiceContent } from "@/content/pl/invoices";
import type { CustomerInvoice } from "@/lib/invoices/customer-invoices";

const { download: content, errors, fileName } = invoiceContent;

type InvoiceDownloadsProps = {
  invoices: CustomerInvoice[];
  // Of the order page; without it the signed-in customer is asked for.
  token?: string;
};

// A button for each invoice and correction of an order.
export function InvoiceDownloads({ invoices, token }: InvoiceDownloadsProps) {
  return invoices.map(({ id, kind, number }) => (
    <DownloadButton
      key={id}
      url="/api/invoices/pdf"
      body={{ invoiceId: id, token }}
      errors={errors}
      texts={{
        ...content,
        button: content.buttons[kind](number ?? ""),
        fileName: () => fileName(number ?? ""),
      }}
    />
  ));
}
