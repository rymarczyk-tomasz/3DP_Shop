"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ActionDialog, type OpenActionDialog } from "@/components/admin/ActionDialog";
import { CompanyFields } from "@/components/ui/CompanyFields";
import { adminInvoicesContent } from "@/content/pl/admin-invoices";
import { fieldProps } from "@/lib/form-field";
import type { InvoiceFormValues } from "@/lib/types/admin-invoices";
import {
  companyDetailsSchema,
  type CompanyDetails,
  type CompanyDetailsInput,
} from "@/lib/validation/checkout";

const { issue: content } = adminInvoicesContent;

type IssueInvoiceDialogProps = OpenActionDialog & {
  initial: InvoiceFormValues;
  onSubmit: (buyer: CompanyDetails) => void;
};

// Mounted only while open. The buyer comes from the order and can still be put right here.
export function IssueInvoiceDialog({ initial, onSubmit, ...dialog }: IssueInvoiceDialogProps) {
  const form = useForm<CompanyDetailsInput, unknown, CompanyDetails>({
    resolver: zodResolver(companyDetailsSchema),
    mode: "onTouched",
    defaultValues: initial,
  });
  return (
    <ActionDialog
      {...dialog}
      texts={content}
      open
      onSubmit={() => void form.handleSubmit(onSubmit)()}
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
    </ActionDialog>
  );
}
