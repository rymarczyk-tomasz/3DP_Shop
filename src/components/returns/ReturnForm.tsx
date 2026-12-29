"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { WithdrawalReview } from "@/components/returns/WithdrawalReview";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { FormAlert } from "@/components/ui/FormAlert";
import { ItemQuantities } from "@/components/ui/ItemQuantities";
import { RadioCard } from "@/components/ui/RadioCard";
import { Textarea } from "@/components/ui/Textarea";
import { returnsContent } from "@/content/pl/returns";
import { withdrawalContent } from "@/content/pl/withdrawal";
import type { ReturnType } from "@/generated/prisma/enums";
import { formatDatePL } from "@/lib/dates";
import { createAccountReturnAction, createGuestReturnAction } from "@/lib/returns/actions";
import { canReport } from "@/lib/returns/eligibility";
import type { ReturnFormData } from "@/lib/returns/return-views";
import type { OrderTarget } from "@/lib/types/orders";
import { returnRequestSchema, type ReturnRequestData } from "@/lib/validation/returns";

const { form: text, types, errors } = returnsContent;

const hints: Record<ReturnType, string> = {
  WITHDRAWAL: text.withdrawalHint,
  COMPLAINT: text.complaintHint,
};

type FieldErrors = { items?: string; reason?: string };

type ReturnFormProps = {
  data: ReturnFormData;
  target: OrderTarget;
  // What this page is for. With both, the customer chooses.
  types?: readonly ReturnType[];
};

// A complaint is sent at once. A withdrawal takes two steps: the statement, then its confirmation.
export function ReturnForm({
  data,
  target,
  types: offered = ["WITHDRAWAL", "COMPLAINT"],
}: ReturnFormProps) {
  const router = useRouter();
  const itemsErrorId = useId();
  const available = offered.filter((option) => canReport(data, option));
  const [type, setType] = useState<ReturnType>(available[0] ?? "WITHDRAWAL");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  // The statement waiting for its confirmation.
  const [review, setReview] = useState<ReturnRequestData | null>(null);
  const returning = useRef(false);
  const [sent, setSent] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  if (sent !== null) {
    return (
      <FormAlert
        tone="success"
        tabIndex={-1}
        // The button that was pressed is gone.
        ref={(message) => message?.focus()}
        className="text-base font-semibold"
      >
        {text.sent(sent)}
      </FormAlert>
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
  const late = window.open && window.late;

  async function send(request: ReturnRequestData) {
    setServerError(null);
    setPending(true);
    try {
      const result =
        target.kind === "account"
          ? await createAccountReturnAction(target.orderNumber, request)
          : await createGuestReturnAction(target.token, request);
      if (!result.ok) {
        setServerError(errors[result.error]);
        return;
      }
      setSent(result.number);
      // What is left to report, and a fresh key for the next request.
      router.refresh();
    } catch {
      // The request may have arrived: sent again with the same key, it is recorded once.
      setServerError(errors.server_error);
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    const input = {
      type,
      items: data.items.map((item) => ({
        orderItemId: item.id,
        quantity: quantities[item.id] ?? 0,
      })),
      reason,
      requestKey: data.requestKey,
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
    if (type === "WITHDRAWAL") setReview(parsed.data);
    else void send(parsed.data);
  }

  if (review) {
    return (
      <WithdrawalReview
        data={data}
        request={review}
        pending={pending}
        error={serverError}
        onConfirm={() => void send(review)}
        onBack={() => {
          setServerError(null);
          setReview(null);
          returning.current = true;
        }}
      />
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-5"
      ref={(form) => {
        // Back from the review: the button that was pressed is gone.
        if (!form || !returning.current) return;
        returning.current = false;
        form.querySelector("select")?.focus();
      }}
    >
      {available.length > 1 ? (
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
              description={hints[option]}
            />
          ))}
        </fieldset>
      ) : (
        <p className="text-muted">{hints[type]}</p>
      )}
      {deadline &&
        (late ? (
          <FormAlert tone="info">{withdrawalContent.late(deadline)}</FormAlert>
        ) : (
          <p className="text-sm text-muted">{text.deadline(deadline)}</p>
        ))}

      <fieldset
        aria-describedby={fieldErrors.items ? itemsErrorId : undefined}
        className="space-y-3"
      >
        <legend className="mb-2 font-semibold">{text.itemsLegend}</legend>
        <ItemQuantities
          items={data.items.map(({ id, name, quantity, remaining }) => ({
            id,
            name,
            note:
              remaining[type] === 0
                ? `${text.ordered(quantity)} · ${text.nothingLeft}`
                : text.ordered(quantity),
            max: remaining[type],
          }))}
          values={quantities}
          onChange={setQuantities}
          selectLabel={text.quantity}
        />
        {fieldErrors.items && <FieldError id={itemsErrorId}>{fieldErrors.items}</FieldError>}
      </fieldset>

      <Textarea
        label={type === "COMPLAINT" ? text.reasonComplaint : text.reasonWithdrawal}
        value={reason}
        maxLength={2000}
        rows={4}
        error={fieldErrors.reason}
        onChange={(event) => setReason(event.target.value)}
      />

      {serverError && <FormAlert tone="error">{serverError}</FormAlert>}
      <Button type="submit" disabled={pending}>
        {pending ? text.submitting : type === "WITHDRAWAL" ? text.next : text.submit}
      </Button>
    </form>
  );
}
