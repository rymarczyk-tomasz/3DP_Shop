"use client";

import { useState } from "react";
import { ActionStatus, type ActionMessage } from "@/components/ui/ActionStatus";
import { Button } from "@/components/ui/Button";
import { companyLookupContent as content } from "@/content/pl/company-lookup";
import type { FoundCompany } from "@/lib/company-lookup/types";

export type CompanyLookupProps = {
  // The NIP in the form at the moment of the click.
  nip: () => string;
  onFound: (company: FoundCompany) => void;
};

async function lookUp(nip: string): Promise<FoundCompany | string> {
  const { errors } = content;
  try {
    const response = await fetch("/api/gus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nip }),
    });
    const body = (await response.json()) as { company?: FoundCompany; error?: string };
    if (response.ok && body.company) return body.company;
    return errors[body.error as keyof typeof errors] ?? errors.unavailable;
  } catch {
    return errors.unavailable;
  }
}

// "Pobierz z GUS": fills the company in by its NIP. The fields stay editable, and the form works
// the same when the register does not answer.
export function CompanyLookup({ nip, onFound }: CompanyLookupProps) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<ActionMessage | null>(null);

  async function run() {
    setPending(true);
    setMessage(null);
    const asked = nip();
    const result = await lookUp(asked);
    setPending(false);
    // The customer may have typed another NIP meanwhile.
    if (nip() !== asked) return;
    if (typeof result === "string") {
      setMessage({ text: result, failed: true });
      return;
    }
    onFound(result);
    setMessage({ text: result.address ? content.done : content.withoutAddress, failed: false });
  }

  return (
    <div>
      <Button variant="secondary" onClick={run} disabled={pending}>
        {pending ? content.pending : content.button}
      </Button>
      <ActionStatus message={message} quiet className="mt-1" />
    </div>
  );
}
