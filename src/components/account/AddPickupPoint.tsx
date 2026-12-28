"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PickupPointPicker } from "@/components/checkout/PickupPointPicker";
import { accountContent } from "@/content/pl/account";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { addPickupPointAction } from "@/lib/account/actions";
import type { PickupPoint, PickupPointMapConfig } from "@/lib/shipping/types";
import { accountActionError } from "./action-error";

// The checkout's point picker (list and broker map); the chosen point is saved right away.
export function AddPickupPoint({ map }: { map: PickupPointMapConfig | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function save(point: PickupPoint) {
    setError(null);
    const message = await accountActionError(() =>
      addPickupPointAction({ carrier: ShippingCarrier.INPOST_LOCKER, pointId: point.id }),
    );
    if (message) setError(message);
    else router.refresh();
  }

  return (
    <PickupPointPicker
      carrier={ShippingCarrier.INPOST_LOCKER}
      selected={null}
      onSelect={save}
      map={map}
      error={error ?? undefined}
      prompt={accountContent.addresses.pickupPrompt}
    />
  );
}
