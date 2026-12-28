"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AddressFields } from "@/components/ui/AddressFields";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { accountContent } from "@/content/pl/account";
import { saveAddressAction } from "@/lib/account/actions";
import type { SavedAddress } from "@/lib/account/saved-data";
import { fieldProps } from "@/lib/form-field";
import { addressInputSchema, type AddressData, type AddressInput } from "@/lib/validation/account";
import { SavedItemDialog } from "./SavedItemDialog";

const { addresses: content } = accountContent;

// `name` is how the page calls the edited address, e.g. "Dom".
type AddressDialogProps = { edited?: { address: SavedAddress; name: string } };

// Adds a delivery address, or edits one.
export function AddressDialog({ edited }: AddressDialogProps) {
  const address = edited?.address;
  const form = useForm<AddressInput, unknown, AddressData>({
    resolver: zodResolver(addressInputSchema),
    mode: "onTouched",
    defaultValues: {
      label: address?.label ?? "",
      name: address?.name ?? "",
      phone: address?.phone ?? "",
      address: {
        street: address?.street ?? "",
        postalCode: address?.postalCode ?? "",
        city: address?.city ?? "",
      },
      isDefault: address?.isDefault ?? false,
    },
  });

  return (
    <SavedItemDialog
      texts={{ add: content.addAddress, edit: content.editAddress }}
      editedName={edited?.name}
      form={form}
      save={(data) => saveAddressAction(address?.id ?? null, data)}
    >
      <Input
        label={content.fields.label}
        hint={content.fields.labelHint}
        autoComplete="off"
        {...fieldProps(form, "label")}
      />
      <Input
        label={content.fields.name}
        autoComplete="shipping name"
        {...fieldProps(form, "name")}
      />
      <Input
        label={content.fields.phone}
        type="tel"
        inputMode="tel"
        autoComplete="shipping tel-national"
        {...fieldProps(form, "phone")}
      />
      <AddressFields
        purpose="shipping"
        labels={content.fields}
        fieldProps={(name) => fieldProps(form, `address.${name}`)}
      />
      {!address?.isDefault && (
        <Checkbox label={content.fields.isDefault} {...form.register("isDefault")} />
      )}
    </SavedItemDialog>
  );
}
