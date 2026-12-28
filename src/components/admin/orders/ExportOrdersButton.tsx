"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import type { OrderStatus } from "@/generated/prisma/enums";
import { warsawDayKey } from "@/lib/admin/dashboard-stats";
import type { AdminActionFailure } from "@/lib/types/admin";

const { export: content, failures } = adminOrdersContent;

function messageFor(body: unknown): string {
  const error = (body as { error?: unknown } | null)?.error;
  return typeof error === "string" && Object.hasOwn(failures, error)
    ? failures[error as AdminActionFailure]
    : failures.server_error;
}

// Downloads the orders of the open tab. fetch() and not a plain form, so a refusal shows here
// instead of replacing the page.
export function ExportOrdersButton({ status }: { status?: OrderStatus }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  async function download() {
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/orders/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        // The proxy answers with its own codes when the session is gone.
        const denied = response.status === 401 || response.status === 403;
        const text = denied
          ? failures.unauthorized
          : messageFor(await response.json().catch(() => null));
        setMessage({ text, failed: true });
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = content.fileName(warsawDayKey(new Date()));
      document.body.append(link);
      link.click();
      link.remove();
      // Safari starts the download after the click handler returns.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMessage({ text: content.done, failed: false });
    } catch {
      setMessage({ text: failures.server_error, failed: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <Button variant="secondary" onClick={download} disabled={pending}>
        <Download aria-hidden className="size-5" />
        {pending ? content.pending : content.button}
      </Button>
      <p
        role="status"
        className={message?.failed ? "mt-1 text-sm text-danger" : "mt-1 text-sm text-muted"}
      >
        {message?.text}
      </p>
    </div>
  );
}
