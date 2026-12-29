import type { ComponentProps } from "react";
import { AddressFields } from "./AddressFields";
import { CompanyLookup, type CompanyLookupProps } from "./CompanyLookup";
import { Input } from "./Input";

type FieldWiring = Omit<ComponentProps<typeof Input>, "label">;

type CompanyFieldsProps = {
  labels: { nip: string; companyName: string } & ComponentProps<typeof AddressFields>["labels"];
  // The form's wiring of each field: its registration, error and the like.
  nip: FieldWiring;
  companyName: FieldWiring;
  addressField: ComponentProps<typeof AddressFields>["fieldProps"];
} & Pick<CompanyLookupProps, "read" | "fill">;

// The company an invoice is for, the same at checkout, in the account and in the panel.
export function CompanyFields({
  labels,
  nip,
  companyName,
  addressField,
  read,
  fill,
}: CompanyFieldsProps) {
  return (
    <>
      <CompanyLookup read={read} fill={fill}>
        <Input
          label={labels.nip}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0000000000"
          {...nip}
        />
      </CompanyLookup>
      <Input label={labels.companyName} autoComplete="organization" {...companyName} />
      <AddressFields purpose="billing" labels={labels} fieldProps={addressField} />
    </>
  );
}
