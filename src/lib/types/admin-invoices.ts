import type { InvoiceKind, InvoiceStatus, KsefStatus } from "@/generated/prisma/enums";
import type { InvoiceProblem } from "@/lib/invoices/types";

// Where a document stands after the admin's click.
export type InvoiceOutcome = "ready" | "waiting" | "ksef" | "problem";

export type AdminInvoice = {
  id: string;
  kind: InvoiceKind;
  status: InvoiceStatus;
  number: string | null;
  issuedAt: Date | null;
  ksefStatus: KsefStatus | null;
  ksefNumber: string | null;
  problem: InvoiceProblem | null;
  // A correction waits until the invoice and the corrections before it are ready.
  waitsForEarlier: boolean;
  // What the admin can do with it now; the server checks each action again.
  canRetry: boolean;
  canRefresh: boolean;
};

// The form behind "Wystaw fakturę", filled with what the order has.
export type InvoiceFormValues = {
  nip: string;
  companyName: string;
  address: { street: string; postalCode: string; city: string };
};

export type AdminInvoices = {
  // Oldest first.
  documents: AdminInvoice[];
  // Null when no invoice can be issued now.
  form: InvoiceFormValues | null;
  // The customer asked for an invoice, but the shop has no provider to issue it.
  notConfigured: boolean;
};
