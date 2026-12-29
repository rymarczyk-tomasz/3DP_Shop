"use client";

import { Printer } from "lucide-react";
import { Button } from "./Button";

export function PrintButton({ label }: { label: string }) {
  return (
    <Button size="sm" className="print:hidden" onClick={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      {label}
    </Button>
  );
}
