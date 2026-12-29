import { invoiceContent } from "@/content/pl/invoices";
import type { InvoiceKind } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { MailAttachment } from "@/lib/email/mailer";
import { getInvoiceProviderById } from "@/lib/invoices/registry";
import { finalInvoiceWhere } from "@/lib/invoices/state";

export const pdfContentType = "application/pdf";

type InvoicePdf = { kind: InvoiceKind; number: string; file: MailAttachment };

export type InvoiceAccess = {
  // Only documents the customer may have; the admin sees every issued one.
  onlyFinal: boolean;
  order?: { id?: string; userId?: string };
};

// Read from the provider each time, so it always shows the KSeF number, and the shop keeps no copy
// of the personal data. Null when there is no such document for this reader. The provider's public
// links are never used.
export async function findInvoicePdf(
  invoiceId: string,
  { onlyFinal, order }: InvoiceAccess,
): Promise<InvoicePdf | null> {
  const invoice = await db.invoice.findFirst({
    where: { id: invoiceId, order, ...(onlyFinal ? finalInvoiceWhere : {}) },
    select: { kind: true, number: true, provider: true, externalId: true },
  });
  if (!invoice?.externalId || !invoice.number) return null;
  const { kind, number } = invoice;
  const provider = getInvoiceProviderById(invoice.provider);
  if (!provider) throw new Error("The invoice provider is not configured");
  const data = await provider.getPdf(invoice.externalId);
  return {
    kind,
    number,
    file: {
      filename: invoiceContent.fileName(number),
      content: Buffer.from(data),
      contentType: pdfContentType,
    },
  };
}

export async function loadInvoicePdf(invoiceId: string): Promise<InvoicePdf> {
  const pdf = await findInvoicePdf(invoiceId, { onlyFinal: true });
  if (!pdf) throw new Error("The invoice is not ready");
  return pdf;
}
