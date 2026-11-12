"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { RadioCard } from "@/components/ui/RadioCard";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { returnsContent } from "@/content/pl/returns";
import type { ReturnType } from "@/generated/prisma/enums";
import { formatDatePL } from "@/lib/dates";
import { createAccountReturnAction, createGuestReturnAction } from "@/lib/returns/actions";
import type { ReturnFormData } from "@/lib/returns/return-views";
import { returnRequestSchema } from "@/lib/validation/returns";

const { form: text, types, errors } = returnsContent;

// Who sends the form: a signed-in owner by order number, or a guest by the order link's token.
export type ReturnFormTarget =
  { kind: "account"; orderNumber: number } | { kind: "guest"; token: string };

type FieldErrors = { items?: string; reason?: string };

export function ReturnForm({ data, target }: { data: ReturnFormData; target: ReturnFormTarget }) {
  const router = useRouter();
  const ids = { error: useId(), items: useId() };
  const available = (["WITHDRAWAL", "COMPLAINT"] as const).filter(
    (type) => data.windows[type].open && data.items.some((item) => item.remaining[type] > 0),
  );
  const [type, setType] = useState<ReturnType>(available[0] ?? "WITHDRAWAL");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  if (sent !== null) {
    return (
      <p role="status" className="rounded-option bg-success-soft p-4 font-semibold text-success">
        {text.sent(sent)}
      </p>
    );
  }
  if (available.length === 0) {
    // A complaint period is the longer one, so it tells why nothing can be reported.
    const complaint = data.windows.COMPLAINT;
    const message = complaint.open
      ? text.nothingToReport
      : complaint.reason === "status"
        ? text.closed.status
        : text.closed.expired;
    return <p className="text-muted">{message}</p>;
  }

  const window = data.windows[type];
  const deadline = window.open && window.deadline ? formatDatePL(window.deadline) : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    const input = {
      type,
      items: data.items.map((item) => ({
        orderItemId: item.id,
        quantity: quantities[item.id] ?? 0,
      })),
      reason,
    };
    const parsed = returnRequestSchema.safeParse(input);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] === "reason" ? "reason" : "items";
        next[key] ??= issue.message;
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    setPending(true);
    try {
      const result =
        target.kind === "account"
          ? await createAccountReturnAction(target.orderNumber, parsed.data)
          : await createGuestReturnAction(target.token, parsed.data);
      if (!result.ok) {
        setServerError(errors[result.error]);
        return;
      }
      setSent(result.number);
      router.refresh();
    } catch {
      setServerError(errors.server_error);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">{text.typeLegend}</legend>
        {available.map((option) => (
          <RadioCard
            key={option}
            name="return-type"
            value={option}
            checked={type === option}
            onChange={() => setType(option)}
            label={types[option]}
            description={option === "WITHDRAWAL" ? text.withdrawalHint : text.complaintHint}
          />
        ))}
      </fieldset>
      {deadline && <p className="text-sm text-muted">{text.deadline(deadline)}</p>}

      <fieldset aria-describedby={fieldErrors.items ? ids.items : undefined} className="space-y-3">
        <legend className="mb-2 font-semibold">{text.itemsLegend}</legend>
        {data.items.map((item) => {
          const left = item.remaining[type];
          return (
            <div
              key={item.id}
              className="grid gap-2 rounded-option bg-bg p-3 sm:grid-cols-[1fr_9rem] sm:items-end"
            >
              <div className="min-w-0">
                <p className="font-semibold break-words">{item.name}</p>
                <p className="text-sm text-muted">
                  {text.ordered(item.quantity)}
                  {left === 0 && ` · ${text.nothingLeft}`}
                </p>
              </div>
              {left > 0 && (
                <Select
                  label={text.quantity(item.name)}
                  className="sm:w-36"
                  value={quantities[item.id] ?? 0}
                  onChange={(event) =>
                    setQuantities((current) => ({
                      ...current,
                      [item.id]: Number(event.target.value),
                    }))
                  }
                >
                  {Array.from({ length: left + 1 }, (_, count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          );
        })}
        {fieldErrors.items && (
          <p id={ids.items} className="text-sm text-danger">
            {fieldErrors.items}
          </p>
        )}
      </fieldset>

      <Textarea
        label={type === "COMPLAINT" ? text.reasonComplaint : text.reasonWithdrawal}
        value={reason}
        maxLength={2000}
        rows={4}
        error={fieldErrors.reason}
        onChange={(event) => setReason(event.target.value)}
      />

      {serverError && (
        <p
          id={ids.error}
          role="alert"
          className="rounded-option bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {serverError}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? text.submitting : text.submit}
      </Button>
    </form>
  );
}
