"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { ActionStatus, type ActionMessage } from "@/components/ui/ActionStatus";
import { Button } from "@/components/ui/Button";
import { downloadFile, type DownloadErrors } from "@/components/ui/download-file";
import { warsawDayKey } from "@/lib/warsaw-day";

type DownloadButtonProps = {
  url: string;
  body: unknown;
  errors: DownloadErrors;
  // Read instead of the button when a list has several of them.
  accessibleName?: string;
  texts: { button: string; pending: string; done: string; fileName: (day: string) => string };
};

// Saves a file made by a route, named by `texts` (it gets today's date).
export function DownloadButton({ url, body, errors, accessibleName, texts }: DownloadButtonProps) {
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
      <Button variant="secondary" onClick={download} disabled={pending} aria-label={accessibleName}>
        <Download aria-hidden className="size-5 shrink-0" />
        {pending ? texts.pending : texts.button}
      </Button>
      <ActionStatus message={message} quiet className="mt-1" />
    </div>
  );
}
