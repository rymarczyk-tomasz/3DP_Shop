import type { ComponentProps } from "react";
import { Input } from "./Input";

type AddressField = "street" | "postalCode" | "city";

type AddressFieldsProps = {
  // Which saved address the browser fills in.
  purpose: "shipping" | "billing";
  labels: Record<AddressField, string>;
  // The form's wiring of each field: its registration, error and the like.
  fieldProps: (name: AddressField) => Omit<ComponentProps<typeof Input>, "label">;
  // "stacked": the street in its own row or grid cell, the code and the city side by side.
  layout?: "stacked" | "row";
};

// Street, postal code and city, the same in every form that asks for a Polish address.
export function AddressFields({
  purpose,
  labels,
  fieldProps,
  layout = "stacked",
}: AddressFieldsProps) {
  const street = (
    <Input
      label={labels.street}
      autoComplete={`${purpose} street-address`}
      {...fieldProps("street")}
    />
  );
  const place = (
    <>
      <Input
        label={labels.postalCode}
        autoComplete={`${purpose} postal-code`}
        placeholder="00-000"
        {...fieldProps("postalCode")}
      />
      <Input
        label={labels.city}
        autoComplete={`${purpose} address-level2`}
        {...fieldProps("city")}
      />
    </>
  );
  return layout === "row" ? (
    <div className="grid gap-4 md:grid-cols-[2fr_1fr_1.5fr]">
      {street}
      {place}
    </div>
  ) : (
    <>
      {street}
      <div className="grid grid-cols-[1fr_1.5fr] gap-4">{place}</div>
    </>
  );
}
