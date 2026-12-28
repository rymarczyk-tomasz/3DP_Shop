"use client";

import { useState, type FormEvent } from "react";
import type { FormStatus } from "@/components/ui/StatusLine";
import { accountContent } from "@/content/pl/account";

// A form with uncontrolled fields that stays on the page: sends its data, shows the result and
// clears the fields after success.
export function useStatusForm(send: (data: FormData) => Promise<FormStatus>) {
  const [status, setStatus] = useState<FormStatus | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setStatus(null);
    try {
      const result = await send(new FormData(form));
      if (result.ok) form.reset();
      setStatus(result);
    } catch {
      setStatus({ ok: false, text: accountContent.errors.server_error });
    } finally {
      setPending(false);
    }
  }

  return { status, pending, onSubmit };
}
