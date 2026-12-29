"use client";

import { MapPin, Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { FurgonetkaPointMap } from "@/components/checkout/FurgonetkaPointMap";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FieldError, fieldControlStyles } from "@/components/ui/Field";
import { checkoutContent } from "@/content/pl/checkout";
import type { ShippingCarrier } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import type { PickupPoint, PickupPointMapConfig } from "@/lib/shipping/types";
import { formatAddress } from "@/lib/shipping/address";

const { delivery, pickupDialog: content } = checkoutContent;

type SearchState =
  { kind: "loading" } | { kind: "done"; points: PickupPoint[] } | { kind: "error" };

type PickupPointPickerProps = {
  carrier: ShippingCarrier;
  selected: PickupPoint | null;
  onSelect: (point: PickupPoint) => void;
  error?: string;
  // The broker's map, offered first; the list search stays as the second way to choose.
  map: PickupPointMapConfig | null;
  // Replaces "Paczkomat: nie wybrano" where nothing stays selected (the account panel).
  prompt?: string;
};

export function PickupPointPicker({
  carrier,
  selected,
  onSelect,
  error,
  map,
  prompt,
}: PickupPointPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ kind: "loading" });
  const searchId = useId();
  const errorId = useId();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    // Waits for a pause in typing before asking the server.
    const timer = window.setTimeout(async () => {
      setState({ kind: "loading" });
      try {
        const params = new URLSearchParams({ carrier, q: query });
        const response = await fetch(`/api/pickup-points?${params}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { points: PickupPoint[] };
        setState({ kind: "done", points: body.points });
      } catch {
        if (!controller.signal.aborted) setState({ kind: "error" });
      }
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query, carrier]);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-option bg-surface-2 p-4",
        error && "border border-danger-border",
      )}
    >
      <p className="min-w-0" aria-live="polite">
        {prompt && !selected ? (
          <span className="font-semibold">{prompt}</span>
        ) : (
          <span className="font-semibold">{delivery.pickupPoint}: </span>
        )}
        {selected ? (
          <span>
            {selected.name}, {formatAddress(selected.address)}
          </span>
        ) : (
          !prompt && <span className="text-muted">{delivery.pickupPointNone}</span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {map?.kind === "furgonetka" && (
          <FurgonetkaPointMap
            config={map}
            carrier={carrier}
            selected={selected}
            onSelect={onSelect}
            describedBy={error ? errorId : undefined}
          />
        )}
        <Dialog
          title={content.title}
          description={content.description}
          open={open}
          onOpenChange={setOpen}
          trigger={
            <Button
              size="sm"
              variant={map ? "secondary" : "primary"}
              className={map ? "border border-border-strong" : undefined}
              aria-describedby={error ? errorId : undefined}
            >
              {map ? (
                <Search aria-hidden className="size-4" />
              ) : (
                <MapPin aria-hidden className="size-4" />
              )}
              {map ? delivery.listButton : selected ? delivery.changePoint : delivery.choosePoint}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            <label htmlFor={searchId} className="sr-only">
              {content.search}
            </label>
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted"
              />
              <input
                id={searchId}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder={content.search}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className={cn(fieldControlStyles, "h-12 pl-12")}
              />
            </div>
            <div aria-live="polite" className="min-h-6">
              {state.kind === "loading" && <p className="text-muted">{content.loading}</p>}
              {state.kind === "error" && <p className="text-danger">{content.error}</p>}
              {state.kind === "done" && state.points.length === 0 && (
                <p className="text-muted">{content.empty}</p>
              )}
            </div>
            {state.kind === "done" && state.points.length > 0 && (
              <ul className="flex flex-col gap-2">
                {state.points.map((point) => (
                  <li key={point.id}>
                    <button
                      type="button"
                      aria-label={content.select(point.name)}
                      aria-pressed={selected?.id === point.id}
                      onClick={() => {
                        onSelect(point);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex min-h-tap w-full flex-col items-start rounded-option border border-border-strong p-3 text-left",
                        "aria-pressed:border-2 aria-pressed:border-accent-ui aria-pressed:bg-accent-soft",
                        "hover:bg-surface-2",
                      )}
                    >
                      <span className="font-semibold">{point.name}</span>
                      <span className="text-sm text-muted">{formatAddress(point.address)}</span>
                      {point.openingHours && (
                        <span className="text-sm text-muted">{point.openingHours}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Dialog>
      </div>
      {error && (
        <FieldError id={errorId} className="w-full">
          {error}
        </FieldError>
      )}
    </div>
  );
}
