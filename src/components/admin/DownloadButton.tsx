"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { downloadFile } from "@/components/admin/download-file";
import type { ActionMessage } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { warsawDayKey } from "@/lib/warsaw-day";

type DownloadButtonProps = {
  url: string;
  body: unknown;
  errors?: Record<string, string>;
  texts: { button: string; pending: string; done: string; fileName: (day: string) => string };
};

// Saves a file made by an admin route, named after today.
export function DownloadButton({ url, body, errors, texts }: DownloadButtonProps) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<ActionMessage | null>(null);

  async function download() {
    setPending(true);
    setMessage(null);
    const error = await downloadFile(url, {
      body,
      errors,
      fileName: texts.fileName(warsawDayKey(new Date())),
    });
    setMessage(error ? { text: error, failed: true } : { text: texts.done, failed: false });
    setPending(false);
  }

  return (
    <div>
      <Button variant="secondary" onClick={download} disabled={pending}>
        <Download aria-hidden className="size-5" />
        {pending ? texts.pending : texts.button}
      </Button>
      <ActionStatus message={message} quiet className="mt-1" />
    </div>
  );
}
