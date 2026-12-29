import { InvoiceKind } from "@/generated/prisma/enums";
import { buildMockPdf } from "@/lib/integrations/mock/pdf";
import type { InvoiceProvider, IssuedInvoice } from "@/lib/invoices/types";

export const mockInvoiceProviderId = "mock";

const prefix = "mock-invoice:";

// "TEST-FV/1042" and "TEST-KOR/1042-x7aj043h", from the references of invoiceReference().
const numberOf = (externalId: string) => {
  const [order, , , refund] = externalId.slice(prefix.length).split("-");
  return refund ? `TEST-KOR/${order}-${refund}` : `TEST-FV/${order}`;
};

const issuedAs = (externalId: string): IssuedInvoice => ({
  externalId,
  number: numberOf(externalId),
  totalGross: null,
  ksefStatus: null,
  ksefNumber: null,
});

// Issues nothing anywhere. The id comes from the reference, so the same document asked for twice is
// the same one, and it needs no memory.
export function createMockInvoiceProvider(): InvoiceProvider {
  return {
    id: mockInvoiceProviderId,
    usesKsef: false,
    issue: async (document) => ({
      ...issuedAs(prefix + document.reference),
      totalGross: document.kind === InvoiceKind.INVOICE ? document.totalGross : null,
    }),
    find: async (reference) => issuedAs(prefix + reference),
    get: async (externalId) => issuedAs(externalId),
    sendToKsef: async (externalId) => issuedAs(externalId),
    getPdf: async (externalId) =>
      new Uint8Array(
        buildMockPdf(["TEST DOCUMENT, NOT AN INVOICE", numberOf(externalId), "Issued by the mock"]),
      ),
  };
}
