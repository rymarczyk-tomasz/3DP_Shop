"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import type { OrderStatus } from "@/generated/prisma/enums";
import { warsawDayKey } from "@/lib/admin/dashboard-stats";
import { downloadFile } from "./download-file";

const { export: content } = adminOrdersContent;

// Downloads the orders of the open tab.
export function ExportOrdersButton({ status }: { status?: OrderStatus }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  async function download() {
    setPending(true);
    setMessage(null);
    const error = await downloadFile("/api/admin/orders/export", {
      body: { status },
      fileName: content.fileName(warsawDayKey(new Date())),
    });
    setMessage(error ? { text: error, failed: true } : { text: content.done, failed: false });
    setPending(false);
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
