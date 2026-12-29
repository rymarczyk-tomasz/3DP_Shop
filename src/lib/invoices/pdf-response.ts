import { findInvoicePdf, type InvoiceAccess } from "@/lib/invoices/pdf";
import { fileResponse, refuse } from "@/lib/route-response";

// The PDF as a download, or a refusal. The caller has checked who asks and says in `access` what
// they may read. `beforeSending` runs only when there is a file.
export async function invoicePdfResponse(
  invoiceId: string,
  access: InvoiceAccess,
  beforeSending?: () => Promise<unknown>,
): Promise<Response> {
  let pdf: Awaited<ReturnType<typeof findInvoicePdf>>;
  try {
    pdf = await findInvoicePdf(invoiceId, access);
  } catch (error) {
    // Without the id: here it is still whatever the browser sent.
    console.error("[invoice] PDF not read", error instanceof Error ? error.name : "unknown");
    return refuse("unavailable", 502);
  }
  if (!pdf) return refuse("not_found", 404);
  await beforeSending?.();
  const { filename: fileName, content, contentType } = pdf.file;
  return fileResponse(new Uint8Array(content), { fileName, contentType });
}
