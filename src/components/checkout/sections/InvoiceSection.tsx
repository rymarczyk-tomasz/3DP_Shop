import { useWatch } from "react-hook-form";
import { AddressFields } from "@/components/ui/AddressFields";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Switch } from "@/components/ui/Switch";
import { checkoutContent } from "@/content/pl/checkout";
import { fieldProps } from "@/lib/form-field";
import type { CheckoutInput } from "@/lib/validation/checkout";
import { addressOf, type CheckoutForm, type SavedCompanies } from "./form";
import { SavedSelect } from "./SavedSelect";

const { invoice: content, saved: savedContent } = checkoutContent;

type InvoiceSectionProps = {
  form: CheckoutForm;
  savedCompanies: SavedCompanies;
  // A signed-in customer can save the company.
  canSave: boolean;
};

export function InvoiceSection({ form, savedCompanies, canSave }: InvoiceSectionProps) {
  const { control, setValue, register, formState } = form;
  const { isSubmitted } = formState;
  const wantsInvoice = useWatch({ control, name: "invoice.wantsInvoice" });

  const setInvoice = (invoice: CheckoutInput["invoice"]) =>
    setValue("invoice", invoice, { shouldValidate: isSubmitted });

  function fillCompany(id: string | undefined) {
    const company = savedCompanies.find((saved) => saved.id === id);
    setInvoice({
      wantsInvoice: true,
      nip: company?.nip ?? "",
      companyName: company?.companyName ?? "",
      address: addressOf(company),
    });
  }

  return (
    <SectionCard
      title={content.heading}
      className="space-y-5"
      aside={
        <Switch
          label={content.toggle}
          checked={wantsInvoice}
          onCheckedChange={(checked) =>
            checked ? fillCompany(savedCompanies[0]?.id) : setInvoice({ wantsInvoice: false })
          }
        />
      }
    >
      {wantsInvoice && (
        <>
          <SavedSelect
            label={savedContent.company}
            options={savedCompanies.map((company) => ({
              id: company.id,
              label: `${company.companyName} (${company.nip})`,
            }))}
            onChoose={fillCompany}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label={content.nip}
              inputMode="numeric"
              autoComplete="off"
              placeholder="0000000000"
              {...fieldProps(form, "invoice.nip")}
            />
            <Input
              label={content.companyName}
              autoComplete="organization"
              {...fieldProps(form, "invoice.companyName")}
            />
            <AddressFields
              purpose="billing"
              labels={content}
              fieldProps={(name) => fieldProps(form, `invoice.address.${name}`)}
            />
          </div>
          {canSave && (
            <Checkbox compact label={savedContent.saveCompany} {...register("save.company")} />
          )}
        </>
      )}
    </SectionCard>
  );
}
