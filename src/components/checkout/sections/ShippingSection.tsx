import { useRef, useState } from "react";
import { PickupPointPicker } from "@/components/checkout/PickupPointPicker";
import { AddressFields } from "@/components/ui/AddressFields";
import { Checkbox } from "@/components/ui/Checkbox";
import { RadioCard } from "@/components/ui/RadioCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { checkoutContent } from "@/content/pl/checkout";
import type { ShippingOption } from "@/lib/checkout/checkout-view";
import { fieldErrorOf, fieldProps } from "@/lib/form-field";
import { formatPLN } from "@/lib/money";
import type { PickupPoint, PickupPointMapConfig } from "@/lib/shipping/types";
import {
  addressOf,
  type Address,
  type CheckoutForm,
  type SavedAddresses,
  type SavedPoints,
} from "./form";
import { SavedSelect } from "./SavedSelect";

const { delivery: content, saved: savedContent } = checkoutContent;

const savedLabel = (address: { label: string | null; street: string; city: string }) =>
  [address.label, `${address.street}, ${address.city}`].filter(Boolean).join(" – ");

type ShippingSectionProps = {
  form: CheckoutForm;
  options: ShippingOption[];
  selected: ShippingOption | null;
  pickupPointMap: PickupPointMapConfig | null;
  savedAddresses: SavedAddresses;
  savedPoints: SavedPoints;
  // A signed-in customer can save the address or the point.
  canSave: boolean;
};

export function ShippingSection({
  form,
  options,
  selected,
  pickupPointMap,
  savedAddresses,
  savedPoints,
  canSave,
}: ShippingSectionProps) {
  const { setValue, getValues, register, formState } = form;
  const { errors, isSubmitted } = formState;
  // What was typed or chosen for the other delivery method, kept for switching back.
  const addressMemory = useRef<Address>(addressOf(savedAddresses[0]));
  const [pickupPoint, setPickupPoint] = useState<PickupPoint | null>(savedPoints[0]?.point ?? null);

  function chooseShipping(option: ShippingOption) {
    const current = getValues("shipping");
    if ("address" in current && current.address) {
      addressMemory.current = current.address as Address;
    }
    setValue(
      "shipping",
      option.needsPickupPoint
        ? { carrier: "INPOST_LOCKER", pickupPointId: pickupPoint?.id ?? "" }
        : { carrier: option.carrier as "INPOST_COURIER" | "DPD", address: addressMemory.current },
      { shouldValidate: isSubmitted },
    );
  }

  function chooseSavedAddress(id: string) {
    const saved = savedAddresses.find((address) => address.id === id);
    if (!saved) return;
    const next = addressOf(saved);
    addressMemory.current = next;
    setValue("shipping.address", next, { shouldValidate: isSubmitted, shouldDirty: true });
  }

  function chooseSavedPoint(id: string) {
    const saved = savedPoints.find((entry) => entry.id === id);
    if (saved) selectPickupPoint(saved.point);
  }

  function selectPickupPoint(point: PickupPoint) {
    setPickupPoint(point);
    setValue(
      "shipping",
      { carrier: "INPOST_LOCKER", pickupPointId: point.id },
      { shouldValidate: true },
    );
  }

  return (
    <SectionCard title={content.heading} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="sr-only">{content.heading}</legend>
        {options.map((option) => (
          <RadioCard
            key={option.carrier}
            name="shipping-carrier"
            value={option.carrier}
            checked={selected?.carrier === option.carrier}
            onChange={() => chooseShipping(option)}
            disabled={!option.available}
            label={option.name}
            description={
              option.available ? (option.description ?? undefined) : content.lockersUnavailable
            }
            aside={
              <span className="font-display text-xl whitespace-nowrap">
                {option.priceGross === 0 ? content.free : formatPLN(option.priceGross)}
              </span>
            }
          />
        ))}
      </fieldset>
      {selected?.needsPickupPoint ? (
        <div className="space-y-3">
          <SavedSelect
            label={savedContent.pickupPoint}
            placeholder={savedContent.choose}
            options={savedPoints.map(({ id, point }) => ({
              id,
              label: `${point.name}, ${point.address.city}`,
            }))}
            value={savedPoints.find((saved) => saved.point.id === pickupPoint?.id)?.id ?? ""}
            onChoose={chooseSavedPoint}
          />
          <PickupPointPicker
            carrier={selected.carrier}
            selected={pickupPoint}
            onSelect={selectPickupPoint}
            map={pickupPointMap}
            error={fieldErrorOf(errors, "shipping.pickupPointId")}
          />
          {canSave && (
            <Checkbox
              compact
              label={savedContent.savePickupPoint}
              {...register("save.pickupPoint")}
            />
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <SavedSelect
            label={savedContent.address}
            options={savedAddresses.map((address) => ({
              id: address.id,
              label: savedLabel(address),
            }))}
            onChoose={chooseSavedAddress}
          />
          <AddressFields
            purpose="shipping"
            layout="row"
            labels={content}
            fieldProps={(name) => ({
              ...fieldProps(form, `shipping.address.${name}`),
              enterKeyHint: "next",
            })}
          />
          {canSave && (
            <Checkbox compact label={savedContent.saveAddress} {...register("save.address")} />
          )}
        </div>
      )}
    </SectionCard>
  );
}
