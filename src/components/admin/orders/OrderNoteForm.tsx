"use client";

import { useState, useTransition, type FormEvent } from "react";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { saveOrderNote } from "@/lib/admin/order-actions";

const { note: content, failures } = adminOrdersContent;

export function OrderNoteForm({ orderId, note }: { orderId: string; note: string }) {
  const [value, setValue] = useState(note);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await saveOrderNote({ orderId, note: value }).catch(() => null);
      if (result?.ok) {
        setSaved(true);
        return;
      }
      const failure = result?.error ?? "server_error";
      setError(failure === "not_found" ? content.notFound : failures[failure]);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-3 *:first:w-full">
      <Textarea
        label={content.label}
        hint={content.hint}
        error={error ?? undefined}
        value={value}
        maxLength={2000}
        onChange={(event) => {
          setValue(event.target.value);
          setSaved(false);
        }}
      />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? content.saving : content.save}
      </Button>
      <ActionStatus
        message={saved ? { text: content.saved, failed: false } : null}
        className="empty:hidden"
      />
    </form>
  );
}
