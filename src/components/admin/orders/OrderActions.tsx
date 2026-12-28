"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { adminOrdersContent, shipmentStatusLabels } from "@/content/pl/admin-orders";
import { ShipmentStatus } from "@/generated/prisma/enums";
import {
  cancel,
  confirmTransfer,
  markDelivered,
  shipManually,
  shipWithBroker,
  startProgress,
  switchMockShipment,
  writeToCustomer,
} from "@/lib/admin/order-change-actions";
import { formatPLN } from "@/lib/money";
import type { AdminActionResult } from "@/lib/types/admin";
import type { AdminOrderActions, OrderActionRefusal } from "@/lib/types/admin-orders";
import { downloadFile } from "./download-file";
import { orderHeadingClasses } from "./styles";
import { useOrderAction } from "./use-order-action";

const { actions: content, label } = adminOrdersContent;

type DialogName = "transfer" | "ship" | "manual" | "deliver" | "cancel" | "message";

type ActionOrder = {
  id: string;
  number: number;
  cancelled: boolean;
  paysByTransfer: boolean;
  // null once the customer's data was removed.
  email: string | null;
  delivery: string;
  shipmentStatus: ShipmentStatus | null;
};

// Everything the admin can do with one order now. The server decides which buttons there are
// (src/lib/admin/available-order-actions.ts) and checks each action again.
export function OrderActions({
  order,
  actions,
}: {
  order: ActionOrder;
  actions: AdminOrderActions;
}) {
  const { message, setMessage, pending, run, messageRef } = useOrderAction();
  const [open, setOpen] = useState<DialogName | null>(null);
  const [downloading, setDownloading] = useState(false);
  // Kept here and not in the dialogs: a failed action or a closed dialog loses nothing.
  const [customerMessage, setCustomerMessage] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");

  const orderId = order.id;
  const show = (name: DialogName) => {
    setMessage(null);
    setOpen(name);
  };

  // Closes the dialog only after success, so a refusal is read where the button was pressed.
  function submit<T>(
    call: () => Promise<AdminActionResult<T, OrderActionRefusal>>,
    onSuccess: (data: T) => string,
  ) {
    run(call, (data) => {
      setOpen(null);
      return onSuccess(data);
    });
  }

  async function downloadLabel() {
    setDownloading(true);
    setMessage(null);
    const error = await downloadFile(`/api/admin/orders/${orderId}/label`, {
      fileName: label.fileName(order.number),
    });
    setMessage(error ? { text: error, failed: true } : { text: label.done, failed: false });
    setDownloading(false);
  }

  // One confirmation dialog: what will happen, the button and the refusal, if any.
  const dialog = (
    name: DialogName,
    texts: { title: string; description: string; submit: string; pending?: string },
    onSubmit: () => void,
    { danger = false, children }: { danger?: boolean; children?: ReactNode } = {},
  ) => (
    <Dialog
      title={texts.title}
      description={texts.description}
      open={open === name}
      onOpenChange={(next) => setOpen(next ? name : null)}
    >
      <form
        className="flex flex-col gap-4 wrap-anywhere"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {children}
        {message?.failed && (
          <p role="alert" className="text-danger">
            {message.text}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant={danger ? "danger" : "primary"} disabled={pending}>
            {pending ? (texts.pending ?? content.pending) : texts.submit}
          </Button>
          <Button variant="secondary" onClick={() => setOpen(null)}>
            {content.back}
          </Button>
        </div>
      </form>
    </Dialog>
  );

  const { transfer, ship, manual, deliver, message: write, mock } = content;
  const { confirmTransferGross } = actions;

  return (
    <section className="space-y-3">
      <h2 className={orderHeadingClasses}>{content.heading}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {confirmTransferGross !== null && (
          <Button onClick={() => show("transfer")}>{transfer.button}</Button>
        )}
        {actions.ship && <Button onClick={() => show("ship")}>{ship.button}</Button>}
        {actions.startProgress && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() =>
              run(
                () => startProgress({ orderId }),
                () => content.progressStarted,
              )
            }
          >
            {content.startProgress}
          </Button>
        )}
        {actions.ship && (
          <Button variant="secondary" onClick={() => show("manual")}>
            {manual.button}
          </Button>
        )}
        {actions.downloadLabel && (
          <Button variant="secondary" onClick={downloadLabel} disabled={downloading}>
            {downloading ? label.pending : label.button}
          </Button>
        )}
        {actions.deliver && (
          <Button variant="secondary" onClick={() => show("deliver")}>
            {deliver.button}
          </Button>
        )}
        {actions.writeToCustomer && (
          <Button variant="secondary" onClick={() => show("message")}>
            {write.button}
          </Button>
        )}
        {actions.cancel && (
          <Button variant="danger" onClick={() => show("cancel")}>
            {content.cancel.button}
          </Button>
        )}
      </div>

      <p
        ref={messageRef}
        tabIndex={-1}
        role="status"
        className={message?.failed ? "text-sm text-danger" : "text-sm text-success"}
      >
        {open === null && message?.text}
      </p>

      {dialog(
        "transfer",
        { ...transfer, description: transfer.description(formatPLN(confirmTransferGross ?? 0)) },
        () =>
          submit(
            () => confirmTransfer({ orderId }),
            ({ restored }) => (restored ? transfer.restored : transfer.done),
          ),
        { children: order.cancelled && <p>{transfer.late}</p> },
      )}
      {dialog(
        "ship",
        ship,
        () =>
          submit(
            () => shipWithBroker({ orderId }),
            ({ unweighedSkus }) =>
              unweighedSkus.length > 0
                ? `${ship.done} ${ship.unweighed(unweighedSkus.join(", "))}`
                : ship.done,
          ),
        { children: <p className="font-semibold">{order.delivery}</p> },
      )}
      {dialog(
        "manual",
        manual,
        () =>
          submit(
            () =>
              shipManually({
                orderId,
                trackingNumber,
                ...(trackingUrl.trim() ? { trackingUrl: trackingUrl.trim() } : {}),
              }),
            () => manual.done,
          ),
        {
          children: (
            <>
              <Input
                label={manual.number}
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                required
                minLength={4}
                maxLength={64}
                autoComplete="off"
              />
              <Input
                type="url"
                label={manual.url}
                hint={manual.urlHint}
                value={trackingUrl}
                onChange={(event) => setTrackingUrl(event.target.value)}
                pattern="https://.+"
                maxLength={500}
                autoComplete="off"
              />
            </>
          ),
        },
      )}
      {dialog("deliver", deliver, () =>
        submit(
          () => markDelivered({ orderId }),
          () => deliver.done,
        ),
      )}
      {dialog(
        "cancel",
        {
          ...content.cancel,
          description: order.paysByTransfer
            ? content.cancel.transferDescription
            : content.cancel.description,
        },
        () =>
          submit(
            () => cancel({ orderId }),
            () => content.cancel.done,
          ),
        { danger: true },
      )}
      {dialog(
        "message",
        { ...write, description: write.description(order.email ?? "") },
        () =>
          submit(
            () => writeToCustomer({ orderId, message: customerMessage }),
            ({ copySent }) => {
              setCustomerMessage("");
              return copySent ? write.done : write.withoutCopy;
            },
          ),
        {
          children: (
            <Textarea
              label={write.label}
              value={customerMessage}
              onChange={(event) => setCustomerMessage(event.target.value)}
              required
              maxLength={5000}
              rows={8}
            />
          ),
        },
      )}

      {actions.switchMockShipment && order.shipmentStatus && (
        <form
          className="flex flex-col items-start gap-3 rounded-option bg-admin-bg p-4 *:first:w-full"
          onSubmit={(event) => {
            event.preventDefault();
            const status = new FormData(event.currentTarget).get("status");
            run(
              () => switchMockShipment({ orderId, status }),
              () => mock.done,
            );
          }}
        >
          <fieldset className="contents">
            <legend className="mb-2 font-semibold">{mock.heading}</legend>
            <Select
              key={order.shipmentStatus}
              label={mock.label}
              name="status"
              defaultValue={order.shipmentStatus}
            >
              {Object.values(ShipmentStatus).map((status) => (
                <option key={status} value={status}>
                  {shipmentStatusLabels[status]}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary" disabled={pending}>
              {mock.submit}
            </Button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
