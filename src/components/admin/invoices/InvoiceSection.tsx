"use client";

import { InvoiceItem } from "@/components/admin/invoices/InvoiceItem";
import { IssueInvoiceDialog } from "@/components/admin/invoices/IssueInvoiceDialog";
import { useActionDialog } from "@/components/admin/use-action-dialog";
import { ActionStatus } from "@/components/ui/ActionStatus";
import { Button } from "@/components/ui/Button";
import { LabelHeading } from "@/components/ui/Heading";
import { adminInvoicesContent as content } from "@/content/pl/admin-invoices";
import { checkInvoice, issueOrderInvoice, retryInvoice } from "@/lib/admin/invoice-actions";
import type { AdminInvoices } from "@/lib/types/admin-invoices";

type InvoiceSectionProps = { orderId: string; data: AdminInvoices };

// The invoice and the corrections of an order, and everything the admin can do with them.
export function InvoiceSection({ orderId, data }: InvoiceSectionProps) {
  const { open, show, submit, run, pending, dialog, status } = useActionDialog<"issue">();
  const { documents, form, notConfigured } = data;
  if (documents.length === 0 && !form && !notConfigured) return null;

  return (
    <section className="space-y-3">
      <LabelHeading>{content.heading}</LabelHeading>
      {documents.length > 0 && (
        <ul className="space-y-3">
          {documents.map((invoice) => (
            <InvoiceItem key={invoice.id} invoice={invoice}>
              {invoice.canRetry && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => retryInvoice({ orderId, invoiceId: invoice.id }),
                      ({ outcome }) => content.outcomes[outcome],
                    )
                  }
                >
                  {content.retry}
                </Button>
              )}
              {invoice.canRefresh && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => checkInvoice({ orderId, invoiceId: invoice.id }),
                      ({ outcome }) => content.outcomes[outcome],
                    )
                  }
                >
                  {content.refresh}
                </Button>
              )}
            </InvoiceItem>
          ))}
        </ul>
      )}
      {notConfigured && <p className="text-muted">{content.notConfigured}</p>}
      {form && (
        <>
          {documents.length === 0 && <p className="text-muted">{content.missing}</p>}
          <Button variant="secondary" onClick={() => show("issue")}>
            {content.issue.button}
          </Button>
        </>
      )}
      <ActionStatus {...status} />

      {open === "issue" && form && (
        <IssueInvoiceDialog
          {...dialog}
          initial={form}
          onSubmit={(buyer) =>
            submit(
              () => issueOrderInvoice({ orderId, buyer }),
              ({ outcome }) => content.outcomes[outcome],
            )
          }
        />
      )}
    </section>
  );
}
