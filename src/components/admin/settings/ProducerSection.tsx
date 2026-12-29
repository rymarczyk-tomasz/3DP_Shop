import { useWatch, type UseFormReturn } from "react-hook-form";
import { AddressFields } from "@/components/ui/AddressFields";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { settingsFormContent } from "@/content/pl/settings-form";
import { fieldProps } from "@/lib/form-field";
import type { SettingsFormData, SettingsFormInput } from "@/lib/validation/settings-form";

const { producer: content } = settingsFormContent;

type ProducerSectionProps = {
  form: UseFormReturn<SettingsFormInput, unknown, SettingsFormData>;
};

// The producer on every product page (GPSR). The company details are only a suggestion: the owner
// checks and saves them.
export function ProducerSection({ form }: ProducerSectionProps) {
  const { name, address, email } = useWatch({ control: form.control, name: "producer" });
  const missing = [name, email, ...Object.values(address)].every((value) => value.trim() === "");

  function copyCompany() {
    const { company, contactEmail } = form.getValues();
    const options = { shouldDirty: true, shouldValidate: true };
    form.setValue("producer.name", company.name, options);
    form.setValue("producer.address", { ...company.address }, options);
    form.setValue("producer.email", contactEmail, options);
  }

  return (
    <SectionCard title={content.title}>
      <p className="text-sm text-muted">{content.intro}</p>
      {missing && (
        <FormAlert tone="error" role="status">
          {content.missing}
        </FormAlert>
      )}
      <div className="space-y-1">
        <Button variant="secondary" size="sm" onClick={copyCompany}>
          {content.copy}
        </Button>
        <p className="text-sm text-muted">{content.copyHint}</p>
      </div>
      <Input
        label={content.name}
        autoComplete="organization"
        {...fieldProps(form, "producer.name")}
      />
      <AddressFields
        purpose="billing"
        labels={content}
        fieldProps={(field) => fieldProps(form, `producer.address.${field}`)}
      />
      <Input label={content.email} type="email" {...fieldProps(form, "producer.email")} />
    </SectionCard>
  );
}
