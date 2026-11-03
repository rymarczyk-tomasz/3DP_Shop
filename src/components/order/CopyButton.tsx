"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { iconButtonStyles } from "@/components/ui/IconButton";

type CopyButtonProps = { value: string; label: string; copiedLabel: string };

export function CopyButton({ value, label, copiedLabel }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      // Clipboard access denied: the value stays selectable on the page.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? copiedLabel : label}
      className={iconButtonStyles({ variant: "ghost" })}
    >
      {copied ? (
        <Check aria-hidden className="size-5 text-success" />
      ) : (
        <Copy aria-hidden className="size-5" />
      )}
    </button>
  );
}
