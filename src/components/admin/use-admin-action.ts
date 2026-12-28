"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import type { AdminActionResult } from "@/lib/types/admin";
import type { OrderActionRefusal } from "@/lib/types/admin-orders";

const { failures, actions } = adminOrdersContent;
const errors: Record<string, string> = { ...failures, ...actions.refusals };

export type ActionMessage = { text: string; failed: boolean };

// Runs one action on an order, a refund or a return at a time and keeps its result for the status line. The page itself is
// refreshed by the action, so the buttons on the screen may change under the message.
export function useAdminAction() {
  const [message, setMessage] = useState<ActionMessage | null>(null);
  const [pending, startTransition] = useTransition();
  const messageRef = useRef<HTMLParagraphElement>(null);

  // The button that was pressed often disappears with the old status, and the keyboard focus with
  // it. Then the result takes the focus. The delay lets a closing dialog return it first.
  useEffect(() => {
    if (!message || pending) return;
    const timer = setTimeout(() => {
      if (document.activeElement === null || document.activeElement === document.body) {
        messageRef.current?.focus();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [message, pending]);

  function run<T>(
    call: () => Promise<AdminActionResult<T, OrderActionRefusal>>,
    onSuccess: (data: T) => string,
  ) {
    if (pending) return;
    setMessage(null);
    startTransition(async () => {
      const result = await call().catch(() => null);
      setMessage(
        result?.ok
          ? { text: onSuccess(result.data), failed: false }
          : { text: errors[result?.error ?? "server_error"]!, failed: true },
      );
    });
  }

  return { message, setMessage, pending, run, messageRef };
}
