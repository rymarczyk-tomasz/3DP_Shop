import type { ComponentProps } from "react";
import type { FoundCompany } from "@/lib/company-lookup/types";
import { AddressFields } from "./AddressFields";
import { CompanyLookup } from "./CompanyLookup";
import { Input } from "./Input";

type FieldWiring = Omit<ComponentProps<typeof Input>, "label">;

type FilledField = "companyName" | `address.${keyof NonNullable<FoundCompany["address"]>}`;

type CompanyFieldsProps = {
  labels: { nip: string; companyName: string } & ComponentProps<typeof AddressFields>["labels"];
  // The form's wiring of each field: its registration, error and the like.
  nip: FieldWiring;
  companyName: FieldWiring;
  addressField: ComponentProps<typeof AddressFields>["fieldProps"];
  // The NIP in the form right now, and how to put in what the register says about it.
  currentNip: () => string | undefined;
  fill: (name: FilledField, value: string) => void;
};

// The company an invoice is for, the same at checkout, in the account and in the panel.
export function CompanyFields({
  labels,
  nip,
  companyName,
  addressField,
  currentNip,
  fill,
}: CompanyFieldsProps) {
  // Without an address in the answer the typed one stays.
  function fillFound({ companyName, address }: FoundCompany) {
    fill("companyName", companyName);
    if (!address) return;
    fill("address.street", address.street);
    fill("address.postalCode", address.postalCode);
    fill("address.city", address.city);
  }

  return (
    <>
      <div className="space-y-2">
        <Input
          label={labels.nip}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0000000000"
          {...nip}
        />
        <CompanyLookup nip={() => currentNip() ?? ""} onFound={fillFound} />
      </div>
      <Input label={labels.companyName} autoComplete="organization" {...companyName} />
      <AddressFields purpose="billing" labels={labels} fieldProps={addressField} />
    </>
  );
}
