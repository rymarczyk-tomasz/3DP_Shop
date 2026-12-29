import { InvoiceStatus, KsefStatus } from "@/generated/prisma/enums";

type InvoiceState = {
  status: InvoiceStatus;
  problem: string | null;
  ksefStatus: KsefStatus | null;
};

const waitingForKsef: readonly KsefStatus[] = [KsefStatus.PROCESSING, KsefStatus.REJECTED];

// Issued for good: the customer may have it and a correction may build on it. A document meant for
// KSeF counts as issued only once KSeF has taken it (or it was issued in the offline mode).
export function isFinal({ status, problem, ksefStatus }: InvoiceState): boolean {
  return (
    status === InvoiceStatus.ISSUED &&
    problem === null &&
    (ksefStatus === null || !waitingForKsef.includes(ksefStatus))
  );
}

// The same as a filter.
export const finalInvoiceWhere = {
  status: InvoiceStatus.ISSUED,
  problem: null,
  OR: [{ ksefStatus: null }, { ksefStatus: { notIn: [...waitingForKsef] } }],
};
