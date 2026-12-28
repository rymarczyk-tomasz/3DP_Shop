"use client";

import { useState, type ReactNode } from "react";
import { ActionDialog, type OpenActionDialog } from "@/components/admin/ActionDialog";
import { Checkbox } from "@/components/ui/Checkbox";
import { ItemQuantities } from "@/components/ui/ItemQuantities";
import { adminRefundsContent } from "@/content/pl/admin-refunds";
import { formatPLN } from "@/lib/money";
import { calculateRefund, RefundSelectionError } from "@/lib/orders/refund-amount";
import type { AdminOverpayment, AdminRefunds } from "@/lib/types/admin-refunds";
import type { RefundSelection } from "@/lib/types/refund";
import { TransferFields, type Transfer } from "./TransferFields";

const { form: content, overpayment: overpaymentContent } = adminRefundsContent;

type RefundForm = NonNullable<AdminRefunds["form"]>;

export type RefundWhat =
  | { kind: "order"; selections: RefundSelection[]; includeShipping: boolean }
  | { kind: "overpayment"; paymentId: string };

type DialogProps = OpenActionDialog & {
  onSubmit: (what: RefundWhat, amountGross: number, transfer?: Transfer) => void;
  transferDays: AdminRefunds["transferDays"];
  keepsReference: boolean;
};

// Pieces chosen when the dialog opens. A return request names its own.
export type InitialSelection = readonly { orderItemId: string; quantity: number }[];

const leftOf = (item: RefundForm["items"][number]) =>
  Math.max(item.quantity - item.refundedQuantity, 0);

function initialQuantities({ items }: RefundForm, initial?: InitialSelection) {
  return Object.fromEntries(
    items.map((item) => {
      const wanted = initial
        ?.filter(({ orderItemId }) => orderItemId === item.id)
        .reduce((sum, { quantity }) => sum + quantity, 0);
      return [item.id, Math.min(wanted ?? leftOf(item), leftOf(item))];
    }),
  );
}

// 0 for a selection that cannot be refunded, such as an empty one.
function refundAmount(
  { items, shipping }: RefundForm,
  selections: RefundSelection[],
  include: boolean,
): number {
  try {
    return calculateRefund({ items, selections, shipping: { ...shipping, include } }).amountGross;
  } catch (error) {
    if (error instanceof RefundSelectionError) return 0;
    throw error;
  }
}

// The part both refunds share: the amount on the button and, for a transfer, its date and title.
function MoneyDialog({
  title,
  note,
  byTransfer,
  amountGross,
  transferDays,
  keepsReference,
  onSubmit,
  children,
  ...dialog
}: OpenActionDialog & {
  title: string;
  // Shown before how the money goes back.
  note?: string;
  byTransfer: boolean;
  amountGross: number;
  transferDays: AdminRefunds["transferDays"];
  keepsReference: boolean;
  onSubmit: (transfer?: Transfer) => void;
  children?: ReactNode;
}) {
  const [transfer, setTransfer] = useState<Transfer>({ day: transferDays.max, reference: "" });
  const amount = formatPLN(amountGross);
  return (
    <ActionDialog
      {...dialog}
      open
      danger
      texts={{
        title,
        description: byTransfer ? content.transferDescription : content.description,
        submit: byTransfer ? content.transferSubmit(amount) : content.submit(amount),
        pending: content.pending,
      }}
      submitDisabled={amountGross === 0}
      onSubmit={() => onSubmit(byTransfer ? transfer : undefined)}
    >
      {note && <p>{note}</p>}
      {children}
      {byTransfer && (
        <TransferFields
          value={transfer}
          onChange={setTransfer}
          days={transferDays}
          withReference={keepsReference}
        />
      )}
    </ActionDialog>
  );
}

// Mounted only while open, so every refund starts from the current state of the order. The
// amount shown comes from the same function the server uses.
export function RefundDialog({
  form,
  initial,
  onSubmit,
  ...dialog
}: DialogProps & { form: RefundForm; initial?: InitialSelection }) {
  const { items, shipping } = form;
  const shippingLeft = shipping.gross - shipping.refundedGross;
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    initialQuantities(form, initial),
  );
  const takesRest = items.every((item) => (quantities[item.id] ?? 0) >= leftOf(item));
  // The delivery goes back with the whole order; with a part of it the admin decides.
  const [includeShipping, setIncludeShipping] = useState(shippingLeft > 0 && takesRest);

  const selections = items
    .map((item) => ({ orderItemId: item.id, quantity: quantities[item.id] ?? 0 }))
    .filter(({ quantity }) => quantity > 0);
  const amountGross = refundAmount(form, selections, includeShipping);
  const whole = takesRest && (includeShipping || shippingLeft <= 0);

  return (
    <MoneyDialog
      {...dialog}
      title={content.title}
      byTransfer={form.byTransfer}
      amountGross={amountGross}
      onSubmit={(transfer) =>
        onSubmit({ kind: "order", selections, includeShipping }, amountGross, transfer)
      }
    >
      <fieldset className="space-y-3">
        <legend className="sr-only">{content.itemsLegend}</legend>
        <ItemQuantities
          items={items.map((item) => ({
            id: item.id,
            name: item.name,
            note: content.left(leftOf(item), item.quantity),
            max: leftOf(item),
          }))}
          values={quantities}
          onChange={setQuantities}
          selectLabel={content.quantity}
        />
        {shippingLeft > 0 && (
          <Checkbox
            label={content.shipping(formatPLN(shippingLeft))}
            checked={includeShipping}
            onChange={(event) => setIncludeShipping(event.target.checked)}
          />
        )}
        {shippingLeft <= 0 && shipping.gross > 0 && (
          <p className="text-muted">{content.shippingDone}</p>
        )}
      </fieldset>
      <div role="status">
        <p className="flex justify-between gap-4 text-xl font-bold">
          <span>{content.amount}</span>
          <span className="whitespace-nowrap">{formatPLN(amountGross)}</span>
        </p>
        <p className="text-sm text-muted">
          {amountGross === 0 ? content.nothing : whole && content.whole}
        </p>
      </div>
    </MoneyDialog>
  );
}

export function OverpaymentDialog({
  overpayment: { paymentId, amountGross, byTransfer },
  onSubmit,
  ...dialog
}: DialogProps & { overpayment: AdminOverpayment }) {
  return (
    <MoneyDialog
      {...dialog}
      title={overpaymentContent.title}
      note={overpaymentContent.description(formatPLN(amountGross))}
      byTransfer={byTransfer}
      amountGross={amountGross}
      onSubmit={(transfer) => onSubmit({ kind: "overpayment", paymentId }, amountGross, transfer)}
    />
  );
}
