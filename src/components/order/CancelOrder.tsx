"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { orderContent } from "@/content/pl/order";
import { cancelOrderAction } from "@/lib/orders/actions";
import type { CancelOrderError, OrderTarget } from "@/lib/types/orders";

const { cancel: content } = orderContent;

// The order is no longer what the page shows, so the page is read again.
const staleAfter: CancelOrderError[] = ["paid_meanwhile", "not_cancellable"];

// "Anuluj zamówienie" for an order that still waits for payment.
export function CancelOrder({ target }: { target: OrderTarget }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      const result = await cancelOrderAction(target);
      if (!result.ok) {
        setError(content.errors[result.error]);
        if (staleAfter.includes(result.error)) router.refresh();
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError(content.errors.server_error);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // The cancellation is on its way and closing would not stop it.
        if (pending) return;
        setOpen(next);
        setError(null);
      }}
      title={content.heading}
      description={content.text}
      trigger={<Button variant="secondary">{content.button}</Button>}
    >
      <div className="space-y-4">
        {error && <FormAlert tone="error">{error}</FormAlert>}
        <div className="flex flex-wrap gap-3">
          <Button onClick={confirm} disabled={pending}>
            {pending ? content.pending : content.confirm}
          </Button>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
            {content.keep}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
