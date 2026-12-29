import { useFieldArray } from "react-hook-form";
import type { FormWith } from "@/components/admin/form/form-part";
import { MoveButtons } from "@/components/admin/form/OrderButtons";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { VatRateSelect } from "@/components/admin/form/VatRateSelect";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { carrierNames, shippingFormContent } from "@/content/pl/shipping-form";
import { fieldProps } from "@/lib/form-field";
import type { ShippingFormData, ShippingFormInput } from "@/lib/validation/shipping-form";

const { methods: content } = shippingFormContent;

type ShippingMethodsSectionProps = { form: FormWith<ShippingFormInput, ShippingFormData> };

export function ShippingMethodsSection({ form }: ShippingMethodsSectionProps) {
  const { fields, move } = useFieldArray({ control: form.control, name: "methods" });
  return (
    <SectionCard title={content.title}>
      <p className="text-sm text-muted">{content.intro}</p>
      {fields.map(({ id, carrier }, index) => {
        const carrierName = carrierNames[carrier];
        return (
          <fieldset key={id} className="flex min-w-0 flex-col gap-3 border-t border-border pt-4">
            <legend className="sr-only">{carrierName}</legend>
            <div className="flex flex-wrap items-center gap-x-3">
              <span aria-hidden className="mr-auto font-semibold">
                {carrierName}
              </span>
              <SwitchField form={form} name={`methods.${index}.active`} label={content.active} />
              <span className="flex">
                <MoveButtons
                  labels={{
                    earlier: content.earlier(carrierName),
                    later: content.later(carrierName),
                  }}
                  index={index}
                  count={fields.length}
                  onMove={(to) => move(index, to)}
                />
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={content.name}
                autoComplete="off"
                {...fieldProps(form, `methods.${index}.name`)}
              />
              <Input
                label={content.description}
                autoComplete="off"
                {...fieldProps(form, `methods.${index}.description`)}
              />
              <Input
                label={content.price}
                inputMode="decimal"
                autoComplete="off"
                {...fieldProps(form, `methods.${index}.price`)}
              />
              <VatRateSelect {...fieldProps(form, `methods.${index}.vatRate`)} />
            </div>
          </fieldset>
        );
      })}
    </SectionCard>
  );
}
