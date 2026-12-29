"use client";

import { useState, type ReactNode } from "react";
import { ActionStatus, type ActionMessage } from "@/components/ui/ActionStatus";
import { Button } from "@/components/ui/Button";
import { companyLookupContent as content } from "@/content/pl/company-lookup";
import type { FoundCompany } from "@/lib/company-lookup/types";

type FilledField = "companyName" | `address.${keyof NonNullable<FoundCompany["address"]>}`;

export type CompanyLookupProps = {
  // The form: what a field holds right now, and how to put a value in.
  read: (field: "nip" | FilledField) => string | undefined;
  fill: (field: FilledField, value: string) => void;
  // The field with the NIP.
  children: ReactNode;
};

function filledFields({ companyName, address }: FoundCompany): [FilledField, string | undefined][] {
  return [
    ["companyName", companyName ?? undefined],
    ["address.street", address?.street],
    ["address.postalCode", address?.postalCode],
    ["address.city", address?.city],
  ];
}

const allFields = filledFields({ companyName: null, address: null }).map(([field]) => field);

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
export function CompanyLookup({ read, fill, children }: CompanyLookupProps) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<ActionMessage | null>(null);

  async function run() {
    setPending(true);
    setMessage(null);
    const nip = read("nip") ?? "";
    const before = new Map(allFields.map((field) => [field, read(field)]));
    const result = await lookUp(nip);
    setPending(false);
    // Another NIP may have been typed meanwhile.
    if (read("nip") !== nip) return;
    if (typeof result === "string") {
      setMessage({ text: result, failed: true });
      return;
    }
    for (const [field, value] of filledFields(result)) {
      // What was typed while the register was answering stays.
      if (value !== undefined && read(field) === before.get(field)) fill(field, value);
    }
    const complete = result.companyName !== null && result.address !== null;
    setMessage({ text: complete ? content.done : content.partly, failed: false });
  }

  return (
    <div className="space-y-2">
      {/* The message is about the NIP that was asked for, so it goes when the NIP changes. */}
      <div onInput={() => setMessage(null)}>{children}</div>
      <Button variant="secondary" onClick={run} disabled={pending}>
        {pending ? content.pending : content.button}
      </Button>
      <ActionStatus message={message} quiet className="mt-1" />
    </div>
  );
}
