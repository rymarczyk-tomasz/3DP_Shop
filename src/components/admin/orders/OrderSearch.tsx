"use client";

import { Search, X } from "lucide-react";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { fieldControlStyles } from "@/components/ui/Field";
import { iconButtonStyles } from "@/components/ui/IconButton";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { searchOrders } from "@/lib/admin/order-actions";
import { cn } from "@/lib/cn";
import type { AdminOrderSearchResult } from "@/lib/types/admin-orders";
import { OrdersTable } from "./OrdersTable";

const { search, failures } = adminOrdersContent;

type OrderSearchProps = {
  selected?: number;
  // Next to the search field, for example the export button.
  actions?: ReactNode;
  // The tabs and the list, replaced by the results while a search is open.
  children: ReactNode;
};

// The phrase lives only in this component: it never reaches the address or the history.
export function OrderSearch({ selected, actions, children }: OrderSearchProps) {
  const [phrase, setPhrase] = useState("");
  const [result, setResult] = useState<AdminOrderSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const answer = await searchOrders({ phrase }).catch(() => null);
      if (answer?.ok) {
        setResult(answer.data);
        return;
      }
      setResult(null);
      const failure = answer?.error ?? "server_error";
      setError(failure === "invalid_input" ? search.tooShort : failures[failure]);
    });
  }

  function clear() {
    setPhrase("");
    setResult(null);
    setError(null);
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <form role="search" onSubmit={submit} className="flex min-w-0 flex-1 basis-72 gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              type="search"
              value={phrase}
              onChange={(event) => setPhrase(event.target.value)}
              maxLength={100}
              autoComplete="off"
              enterKeyHint="search"
              aria-label={search.label}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "order-search-error" : undefined}
              placeholder={search.placeholder}
              className={cn(
                fieldControlStyles,
                "h-12 appearance-none pr-12 [&::-webkit-search-cancel-button]:hidden",
              )}
            />
            {(phrase || result) && (
              <button
                type="button"
                onClick={clear}
                aria-label={search.clear}
                className={cn(iconButtonStyles({ variant: "ghost" }), "absolute top-0.5 right-0.5")}
              >
                <X aria-hidden className="size-5" />
              </button>
            )}
          </div>
          <Button type="submit" variant="secondary" disabled={pending}>
            <Search aria-hidden className="size-5" />
            <span className="sr-only sm:not-sr-only">{search.submit}</span>
          </Button>
        </form>
        {actions}
      </div>

      {error && (
        <p id="order-search-error" role="alert" className="text-danger">
          {error}
        </p>
      )}
      <p role="status" className={result ? "font-semibold" : "sr-only"}>
        {result && (result.orders.length === 0 ? search.empty : search.found(result.orders.length))}
      </p>

      {result === null
        ? children
        : result.orders.length > 0 && (
            <div className="rounded-card bg-surface p-3 sm:p-5">
              {result.hasMore && (
                <p className="mb-3 text-muted">{search.limited(result.orders.length)}</p>
              )}
              <OrdersTable orders={result.orders} selected={selected} />
            </div>
          )}
    </div>
  );
}
