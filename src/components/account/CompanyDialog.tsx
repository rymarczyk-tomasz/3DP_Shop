"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Checkbox } from "@/components/ui/Checkbox";
import { CompanyFields } from "@/components/ui/CompanyFields";
import { accountContent } from "@/content/pl/account";
import { saveCompanyAction } from "@/lib/account/actions";
import type { SavedCompany } from "@/lib/account/saved-data";
import { fieldProps } from "@/lib/form-field";
import { companyInputSchema, type CompanyData, type CompanyInput } from "@/lib/validation/account";
import { SavedItemDialog } from "./SavedItemDialog";

const { details: content } = accountContent;

// Adds invoice data for one NIP, or edits it when `company` is given.
export function CompanyDialog({ company }: { company?: SavedCompany }) {
  const form = useForm<CompanyInput, unknown, CompanyData>({
    resolver: zodResolver(companyInputSchema),
    mode: "onTouched",
    defaultValues: {
      nip: company?.nip ?? "",
      companyName: company?.companyName ?? "",
      address: {
        street: company?.street ?? "",
        postalCode: company?.postalCode ?? "",
        city: company?.city ?? "",
      },
      isDefault: company?.isDefault ?? false,
    },
  });

  return (
    <SavedItemDialog
      texts={{ add: content.addCompany, edit: content.editCompany }}
      editedName={company?.companyName}
      form={form}
      save={(data) => saveCompanyAction(company?.id ?? null, data)}
    >
      <CompanyFields
        labels={content}
        nip={fieldProps(form, "nip")}
        companyName={fieldProps(form, "companyName")}
        addressField={(name) => fieldProps(form, `address.${name}`)}
        currentNip={() => form.getValues("nip")}
        fill={(name, value) =>
          form.setValue(name, value, { shouldDirty: true, shouldValidate: true })
        }
      />
      {!company?.isDefault && (
        <Checkbox label={content.isDefault} {...form.register("isDefault")} />
      )}
    </SavedItemDialog>
  );
}
