"use client";

import { useState } from "react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { SectionHeading } from "@/components/admin/Details";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { adminRefundsContent as content } from "@/content/pl/admin-refunds";
import { refundOrder, resolveRefund, retryRefund } from "@/lib/admin/refund-actions";
import { formatPLN } from "@/lib/money";
import type { AdminOverpayment, AdminRefund, AdminRefunds } from "@/lib/types/admin-refunds";
import {
  OverpaymentDialog,
  RefundDialog,
  type InitialSelection,
  type RefundWhat,
} from "./RefundDialog";
import { RefundItem } from "./RefundItem";
import { ResolveDialog } from "./ResolveDialog";
import type { Transfer } from "./TransferFields";

type OpenDialog =
  | { kind: "refund" }
  | { kind: "overpayment"; overpayment: AdminOverpayment }
  | { kind: "resolve" | "override"; refund: AdminRefund };

type RefundSectionProps = {
  orderId: string;
  data: AdminRefunds;
  // Refunds for this return request; the dialog starts from the pieces it names.
  request?: { id: string; items: InitialSelection };
};

// The refunds of an order, or of one return request, and everything the admin can do with them.
export function RefundSection({ orderId, data, request }: RefundSectionProps) {
  const { message, setMessage, pending, run, messageRef } = useAdminAction();
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const { refunds, form, overpayments, transferDays, keepsReference } = data;

  const show = (dialog: OpenDialog) => {
    setMessage(null);
    setOpen(dialog);
  };
  const dialog = { pending, message, onClose: () => setOpen(null) };

  const retry = ({ id, heldAt }: AdminRefund) =>
    retryRefund({ orderId, refundId: id, seenHeldAt: heldAt });

  const submit = (what: RefundWhat, amountGross: number, transfer?: Transfer) =>
    run(
      () =>
        refundOrder({
          orderId,
          what: what.kind === "order" ? { ...what, returnRequestId: request?.id } : what,
          transfer,
          seenRefundCount: data.refundCount,
          seenAmountGross: amountGross,
        }),
      ({ outcome }) => {
        setOpen(null);
        return content.outcomes[outcome];
      },
    );

  return (
    <section className="space-y-3">
      {(refunds.length > 0 || form || overpayments.length > 0) && (
        <SectionHeading>{content.heading}</SectionHeading>
      )}
      {refunds.length > 0 && (
        <ul className="space-y-3">
          {refunds.map((refund) => (
            <RefundItem key={refund.id} refund={refund}>
              {refund.waiting === "held" && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => show({ kind: "override", refund })}
                >
                  {content.override.button}
                </Button>
              )}
              {refund.waiting === "queued" && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => retry(refund),
                      ({ outcome }) => content.outcomes[outcome],
                    )
                  }
                >
                  {content.retry}
                </Button>
              )}
              {refund.waiting && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => show({ kind: "resolve", refund })}
                >
                  {content.resolve.button}
                </Button>
              )}
            </RefundItem>
          ))}
        </ul>
      )}
      {(form || overpayments.length > 0) && (
        <div className="flex flex-wrap gap-3">
          {form && (
            <Button variant="danger" onClick={() => show({ kind: "refund" })}>
              {content.form.button}
            </Button>
          )}
          {overpayments.map((overpayment) => (
            <Button
              key={overpayment.paymentId}
              variant="danger"
              onClick={() => show({ kind: "overpayment", overpayment })}
            >
              {content.overpayment.button(formatPLN(overpayment.amountGross))}
            </Button>
          ))}
        </div>
      )}
      <ActionStatus message={open === null ? message : null} messageRef={messageRef} />

      {open?.kind === "refund" && form && (
        <RefundDialog
          {...dialog}
          form={form}
          initial={request?.items}
          transferDays={transferDays}
          keepsReference={keepsReference}
          onSubmit={submit}
        />
      )}
      {open?.kind === "overpayment" && (
        <OverpaymentDialog
          {...dialog}
          overpayment={open.overpayment}
          transferDays={transferDays}
          keepsReference={keepsReference}
          onSubmit={submit}
        />
      )}
      {open?.kind === "override" && (
        <ActionDialog
          {...dialog}
          open
          danger
          texts={{
            title: content.override.title,
            description: content.override.description(formatPLN(open.refund.amountGross)),
            submit: content.override.submit(formatPLN(open.refund.amountGross)),
          }}
          onSubmit={() =>
            run(
              () => retry(open.refund),
              ({ outcome }) => {
                setOpen(null);
                return content.outcomes[outcome];
              },
            )
          }
        >
          <p>{content.override.check}</p>
        </ActionDialog>
      )}
      {open?.kind === "resolve" && (
        <ResolveDialog
          {...dialog}
          amountGross={open.refund.amountGross}
          canFail={open.refund.canFail}
          onSubmit={(outcome) =>
            run(
              () => resolveRefund({ orderId, refundId: open.refund.id, outcome }),
              () => {
                setOpen(null);
                return content.resolve.done;
              },
            )
          }
        />
      )}
    </section>
  );
}
