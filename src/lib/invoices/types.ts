import type { InvoiceKind, KsefStatus, PaymentMethod } from "@/generated/prisma/enums";
import type { PostalAddress } from "@/lib/shipping/types";

// Contract of the module that issues invoices (docs/FAKTUROWNIA.md). Amounts are gross, in grosze;
// the provider works out the net and the VAT from them.

export type InvoiceBuyer = { nip: string; companyName: string; address: PostalAddress };

export type InvoiceLine = {
  name: string;
  quantity: number;
  vatRate: number;
  // What the customer paid for the whole line, after the discount.
  totalGross: number;
};

type LineState = { quantity: number; totalGross: number };

export type CorrectionLine = {
  name: string;
  vatRate: number;
  before: LineState;
  after: LineState;
};

type DocumentBase = {
  // Unique per document and the same in every attempt: how the provider refuses a second copy and
  // how the shop finds the first one.
  reference: string;
  buyer: InvoiceBuyer;
  // Polish calendar days, YYYY-MM-DD.
  issueDay: string;
  saleDay: string;
  // When the money came in, or went out for a correction.
  paidDay: string;
  paymentMethod: PaymentMethod;
  // What the whole document has to come to; below zero for a correction.
  totalGross: number;
};

export type VatInvoiceDocument = DocumentBase & {
  kind: "INVOICE";
  lines: InvoiceLine[];
};

export type CorrectionDocument = DocumentBase & {
  kind: "CORRECTION";
  // The provider's id of the invoice it corrects.
  correctedExternalId: string;
  lines: CorrectionLine[];
};

export type InvoiceDocument = VatInvoiceDocument | CorrectionDocument;

export type IssuedInvoice = {
  externalId: string;
  number: string;
  // What the provider counted; null when it does not say, and then the document is held back.
  totalGross: number | null;
  // "SERVER_ERROR": KSeF failed and the provider does not repeat it. Null: not sent to KSeF.
  ksefStatus: KsefStatus | "SERVER_ERROR" | null;
  ksefNumber: string | null;
};

export interface InvoiceProvider {
  readonly id: string;
  // The shop asks for every document to be sent to KSeF and waits for its number.
  readonly usesKsef: boolean;
  // Throws InvoiceRefusedError when the provider has certainly created nothing.
  issue(document: InvoiceDocument): Promise<IssuedInvoice>;
  // The document an earlier attempt may have created.
  find(reference: string, kind: InvoiceKind): Promise<IssuedInvoice | null>;
  get(externalId: string): Promise<IssuedInvoice>;
  sendToKsef(externalId: string): Promise<IssuedInvoice>;
  getPdf(externalId: string): Promise<Uint8Array<ArrayBuffer>>;
}

export class InvoiceRefusedError extends Error {
  constructor(
    // "data": the document itself is wrong and the same call would fail again. "access": the key,
    // the address or a limit; worth another try later. "duplicate": there is a document with this
    // reference already.
    readonly reason: "data" | "access" | "duplicate",
    // Names of the fields and codes only, never values.
    details: string,
  ) {
    super(`Invoice refused: ${details}`);
    this.name = "InvoiceRefusedError";
  }
}

// What the owner is told about. The first three stop the document (FAILED), "total_mismatch"
// keeps an issued one from the customer, and the rest are only reported.
export const invoiceProblems = [
  "buyer_incomplete",
  "refused",
  "amounts",
  "total_mismatch",
  "not_sent",
  "ksef_rejected",
  "ksef_waiting",
] as const;

export type InvoiceProblem = (typeof invoiceProblems)[number];

export const asInvoiceProblem = (value: string | null | undefined): InvoiceProblem | null =>
  invoiceProblems.find((problem) => problem === value) ?? null;
