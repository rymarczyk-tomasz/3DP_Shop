"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { orderContent } from "@/content/pl/order";
import { retryPayment } from "@/lib/orders/actions";

const { payment: content } = orderContent;

type RetryPaymentFormProps = { token: string; method: "ONLINE" | "BLIK" };

export function RetryPaymentForm({ token, method }: RetryPaymentFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [blikCode, setBlikCode] = useState("");
  const isBlik = method === "BLIK";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await retryPayment({ token, blikCode: isBlik ? blikCode : undefined });
      if (!result.ok) {
        setError(
          result.error === "rate_limited"
            ? content.rateLimited
            : result.error === "invalid_input"
              ? content.startFailures.invalid_blik
              : content.serverError,
        );
        return;
      }
      const next = result.payment;
      if (next.kind === "redirect") {
        window.location.assign(next.url);
      } else if (next.kind === "failed") {
        setError(content.startFailures[next.reason]);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:max-w-sm" noValidate>
      {isBlik && (
        <Input
          label={content.blikLabel}
          name="blikCode"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder="000000"
          value={blikCode}
          onChange={(event) => setBlikCode(event.target.value.replace(/\D/g, ""))}
          error={error ?? undefined}
          className="font-mono tracking-[0.3em]"
        />
      )}
      <Button type="submit" disabled={pending || (isBlik && blikCode.length !== 6)}>
        {isBlik ? content.retryBlik : content.retryOnline}
      </Button>
      {error && (
        <p role="alert" className={isBlik ? "sr-only" : "text-sm text-danger"}>
          {error}
        </p>
      )}
    </form>
  );
}
