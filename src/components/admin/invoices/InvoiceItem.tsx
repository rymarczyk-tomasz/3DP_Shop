import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { DownloadButton } from "@/components/ui/DownloadButton";
import { adminFailures } from "@/content/pl/admin";
import { adminInvoicesContent as content, invoiceProblemTexts } from "@/content/pl/admin-invoices";
import { invoiceContent } from "@/content/pl/invoices";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { formatDatePL } from "@/lib/dates";
import type { AdminInvoice } from "@/lib/types/admin-invoices";

const errors = { ...invoiceContent.errors, ...adminFailures };

const tones = {
  [InvoiceStatus.PENDING]: "info",
  [InvoiceStatus.ISSUED]: "success",
  [InvoiceStatus.FAILED]: "danger",
  [InvoiceStatus.CANCELLED]: "neutral",
} as const;

// One document in the list; the children are its other buttons.
export function InvoiceItem({
  invoice,
  children,
}: {
  invoice: AdminInvoice;
  children?: ReactNode;
}) {
  const { id, kind, status, number, issuedAt, ksefStatus, ksefNumber, problem } = invoice;
  const facts = [
    ...(issuedAt ? [content.issuedAt(formatDatePL(issuedAt))] : []),
    ...(ksefStatus ? [content.ksefStatuses[ksefStatus]] : []),
    ...(ksefNumber ? [content.ksefNumber(ksefNumber)] : []),
  ];
  return (
    <li className="space-y-1 rounded-option bg-admin-bg p-4 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold">
          {content.kinds[kind]} {number}
        </span>
        <Badge tone={tones[status]}>{content.statuses[status]}</Badge>
      </div>
      {facts.length > 0 && <p className="text-[13px] text-muted">{facts.join(" · ")}</p>}
      {invoice.waitsForEarlier && <p className="text-sm">{content.waitsForEarlier}</p>}
      {problem && <p className="text-sm text-danger">{invoiceProblemTexts[problem]}</p>}
      <div className="flex flex-wrap gap-3 pt-2 empty:hidden">
        {number && (
          <DownloadButton
            url={`/api/admin/invoices/${id}/pdf`}
            body={{}}
            errors={errors}
            accessibleName={content.download.document(number)}
            texts={{ ...content.download, fileName: () => invoiceContent.fileName(number) }}
          />
        )}
        {children}
      </div>
    </li>
  );
}
