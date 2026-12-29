"use client";

import { useState } from "react";
import { orderActionErrors } from "@/content/pl/admin-orders";
import type { AdminActionFailure, AdminActionResult } from "@/lib/types/admin";
import type { OrderActionRefusal } from "@/lib/types/admin-orders";
import { useAdminAction } from "./use-admin-action";

// useAdminAction() for a section whose actions ask first: which dialog is open, and where the
// result is read. `Open` is the name of a dialog or everything one needs.
export function useDialogAction<Open, E extends string>(
  errors: Record<AdminActionFailure | E, string>,
) {
  const { message, setMessage, pending, run, messageRef } = useAdminAction<E>(errors);
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  function show(dialog: Open) {
    setMessage(null);
    setOpen(dialog);
  }

  // Closes the dialog only after success, so a refusal is read where the button was pressed.
  function submit<T>(call: () => Promise<AdminActionResult<T, E>>, onSuccess: (data: T) => string) {
    run(call, (data) => {
      close();
      return onSuccess(data);
    });
  }

  return {
    open,
    show,
    submit,
    run,
    pending,
    setMessage,
    // For <ActionDialog>.
    dialog: { pending, message, onClose: close },
    // For <ActionStatus>, which stays silent while a dialog shows the message itself.
    status: { message: open === null ? message : null, messageRef },
  };
}

// For an order, a refund or a return request.
export const useActionDialog = <Open>() =>
  useDialogAction<Open, OrderActionRefusal>(orderActionErrors);
