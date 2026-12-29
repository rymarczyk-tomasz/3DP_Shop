"use client";

import { Map as MapIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { checkoutContent } from "@/content/pl/checkout";
import type { ShippingCarrier } from "@/generated/prisma/enums";
import { furgonetkaMapScriptUrl } from "@/lib/integrations/furgonetka/map";
import type { PickupPoint, PickupPointMapConfig } from "@/lib/shipping/types";

const { delivery } = checkoutContent;

// The part of Furgonetka's map API we use (https://furgonetka.pl/api/mapa).
type FurgonetkaMapOptions = {
  apiKey: string;
  courierServices: string[];
  availableServiceTypes: string[];
  showServiceTypeFilter: boolean;
  env: "sandbox" | "production";
  locale: string;
  pointId?: string;
  callback: (params: { point: { code: string } }) => void;
  closeModalCallback: () => void;
};

declare global {
  interface Window {
    Furgonetka?: { Map: new (options: FurgonetkaMapOptions) => { show(): void } };
  }
}

const scriptTimeoutMs = 15_000;

let scriptLoading: Promise<void> | null = null;

// Loads the script once, on the first click, so /kasa stays light and the visitor's address
// reaches Furgonetka only after they open the map. A failed load can be tried again.
function loadMapScript(): Promise<void> {
  if (window.Furgonetka) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = window.setTimeout(() => reject(new Error("map script timeout")), scriptTimeoutMs);
    script.src = furgonetkaMapScriptUrl;
    script.async = true;
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.Furgonetka) resolve();
      else reject(new Error("map script loaded without Furgonetka"));
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("map script failed"));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    scriptLoading = null;
    throw error;
  });
  return scriptLoading;
}

type Status = "idle" | "loading" | "checking" | "error" | "not_locker" | "check_error";

type FurgonetkaPointMapProps = {
  config: PickupPointMapConfig;
  carrier: ShippingCarrier;
  selected: PickupPoint | null;
  onSelect: (point: PickupPoint) => void;
  describedBy?: string;
};

// Furgonetka's map in its own modal. The map returns only the point's code, so the point is
// checked on the server, which also returns the address shown in the form.
export function FurgonetkaPointMap({
  config,
  carrier,
  selected,
  onSelect,
  describedBy,
}: FurgonetkaPointMapProps) {
  const [status, setStatus] = useState<Status>("idle");
  const buttonRef = useRef<HTMLButtonElement>(null);

  async function choose(code: string) {
    setStatus("checking");
    try {
      const params = new URLSearchParams({ carrier, id: code });
      const response = await fetch(`/api/pickup-points?${params}`, { cache: "no-store" });
      if (response.status === 404) {
        setStatus("not_locker");
        return;
      }
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { point: PickupPoint };
      onSelect(body.point);
      setStatus("idle");
    } catch {
      setStatus("check_error");
    }
    buttonRef.current?.focus();
  }

  async function open() {
    setStatus("loading");
    try {
      await loadMapScript();
    } catch {
      setStatus("error");
      return;
    }
    setStatus("idle");
    new window.Furgonetka!.Map({
      apiKey: config.apiKey,
      courierServices: ["inpost"],
      // Lockers only: the "Paczkomat" method takes no PaczkoPunkt counters.
      availableServiceTypes: ["parcel_machine"],
      showServiceTypeFilter: false,
      env: config.sandbox ? "sandbox" : "production",
      locale: "pl",
      ...(selected ? { pointId: selected.id } : {}),
      callback: ({ point }) => void choose(point.code),
      closeModalCallback: () => buttonRef.current?.focus(),
    }).show();
  }

  const message = {
    idle: delivery.mapNotice,
    loading: delivery.mapLoading,
    checking: delivery.mapChecking,
    error: delivery.mapError,
    not_locker: delivery.mapNotLocker,
    check_error: delivery.mapCheckError,
  }[status];
  const isProblem = status === "error" || status === "not_locker" || status === "check_error";

  return (
    <>
      <Button
        ref={buttonRef}
        size="sm"
        onClick={() => void open()}
        disabled={status === "loading" || status === "checking"}
        aria-describedby={describedBy}
      >
        <MapIcon aria-hidden className="size-4" />
        {delivery.mapButton}
      </Button>
      <p
        role={isProblem ? "alert" : "status"}
        className={isProblem ? "w-full text-sm text-danger" : "w-full text-sm text-muted"}
      >
        {message}
      </p>
    </>
  );
}
