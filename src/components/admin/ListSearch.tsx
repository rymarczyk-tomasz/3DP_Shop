"use client";

import { Search, X } from "lucide-react";
import { useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ListCard } from "@/components/admin/ListNavigation";
import { Button } from "@/components/ui/Button";
import { fieldControlStyles } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { adminContent, adminFailures } from "@/content/pl/admin";
import { cn } from "@/lib/cn";
import type { AdminActionResult } from "@/lib/types/admin";

const { search: content } = adminContent;

type ListSearchProps<Row> = {
  texts: { label: string; placeholder: string; tooShort: string };
  // A Server Action that returns the rows found, at most as many as it shows.
  search: (phrase: string) => Promise<AdminActionResult<{ rows: Row[]; hasMore: boolean }>>;
  renderRows: (rows: Row[]) => ReactNode;
  // Next to the search field, for example the export button.
  actions?: ReactNode;
  // The list, replaced by the results while a search is open.
  children: ReactNode;
};

// The search of a list of people. The phrase lives only in this component: it never reaches the
// address or the history.
export function ListSearch<Row>({
  texts,
  search,
  renderRows,
  actions,
  children,
}: ListSearchProps<Row>) {
  const errorId = useId();
  const [phrase, setPhrase] = useState("");
  const [result, setResult] = useState<{ rows: Row[]; hasMore: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Clearing the search also drops the answer that is still on its way.
  const latest = useRef(0);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    const current = ++latest.current;
    startTransition(async () => {
      const answer = await search(phrase).catch(() => null);
      if (current !== latest.current) return;
      if (answer?.ok) {
        setResult(answer.data);
        return;
      }
      setResult(null);
      const failure = answer?.error ?? "server_error";
      setError(failure === "invalid_input" ? texts.tooShort : adminFailures[failure]);
    });
  }

  function clear() {
    latest.current += 1;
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
              aria-label={texts.label}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              placeholder={texts.placeholder}
              className={cn(
                fieldControlStyles,
                "h-12 appearance-none pr-12 [&::-webkit-search-cancel-button]:hidden",
              )}
            />
            {(phrase || result) && (
              <IconButton
                variant="ghost"
                label={content.clear}
                onClick={clear}
                className="absolute top-0.5 right-0.5"
              >
                <X aria-hidden className="size-5" />
              </IconButton>
            )}
          </div>
          <Button type="submit" variant="secondary" disabled={pending}>
            <Search aria-hidden className="size-5" />
            <span className="sr-only sm:not-sr-only">{content.submit}</span>
          </Button>
        </form>
        {actions}
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-danger">
          {error}
        </p>
      )}
      <p role="status" className={result ? "font-semibold" : "sr-only"}>
        {result && (result.rows.length === 0 ? content.empty : content.found(result.rows.length))}
      </p>

      {result === null
        ? children
        : result.rows.length > 0 && (
            <ListCard>
              {result.hasMore && (
                <p className="mb-3 text-muted">{content.limited(result.rows.length)}</p>
              )}
              {renderRows(result.rows)}
            </ListCard>
          )}
    </div>
  );
}
