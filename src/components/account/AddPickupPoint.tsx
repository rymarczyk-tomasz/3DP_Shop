"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PickupPointPicker } from "@/components/checkout/PickupPointPicker";
import { accountContent } from "@/content/pl/account";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { addPickupPointAction } from "@/lib/account/actions";
import type { PickupPoint, PickupPointMapConfig } from "@/lib/shipping/types";

const { errors } = accountContent;

// The checkout's point picker (list and broker map); the chosen point is saved right away.
export function AddPickupPoint({ map }: { map: PickupPointMapConfig | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | undefined>();

  async function save(point: PickupPoint) {
    setError(undefined);
    try {
      const result = await addPickupPointAction({
        carrier: ShippingCarrier.INPOST_LOCKER,
        pointId: point.id,
      });
      if (!result.ok) setError(errors[result.error]);
      else router.refresh();
    } catch {
      setError(errors.server_error);
    }
  }

  return (
    <PickupPointPicker
      carrier={ShippingCarrier.INPOST_LOCKER}
      selected={null}
      onSelect={save}
      map={map}
      error={error}
      prompt={accountContent.addresses.pickupPrompt}
    />
  );
}
