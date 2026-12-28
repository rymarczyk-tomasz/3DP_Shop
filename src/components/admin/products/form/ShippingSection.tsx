import { useWatch } from "react-hook-form";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { Input } from "@/components/ui/Input";
import { RadioCard } from "@/components/ui/RadioCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { Select } from "@/components/ui/Select";
import { parcelSizeLabels, productFormContent } from "@/content/pl/product-form";
import { ParcelSize, ProductAvailability } from "@/generated/prisma/enums";
import { fieldProps } from "@/lib/form-field";
import type { FormSectionProps } from "./product-form-type";

const { shipping: content } = productFormContent;

export function ShippingSection({ form }: FormSectionProps) {
  const availability = useWatch({ control: form.control, name: "availability" });
  return (
    <SectionCard title={content.title}>
      <fieldset className="space-y-3">
        <legend className="sr-only">{content.availability}</legend>
        <RadioCard
          label={content.ready}
          description={content.readyHint}
          value={ProductAvailability.READY}
          {...form.register("availability")}
        />
        <RadioCard
          label={content.madeToOrder}
          description={content.madeToOrderHint}
          value={ProductAvailability.MADE_TO_ORDER}
          {...form.register("availability")}
        />
      </fieldset>
      {availability === ProductAvailability.MADE_TO_ORDER && (
        <Input
          label={content.leadTimeDays}
          inputMode="numeric"
          autoComplete="off"
          {...fieldProps(form, "leadTimeDays")}
        />
      )}
      <SwitchField form={form} name="salesPaused" label={content.salesPaused} />
      <div className="grid items-end gap-4 min-[420px]:grid-cols-2">
        <Input
          label={content.sku}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          {...fieldProps(form, "sku")}
        />
        <Input
          label={content.maxQuantityPerOrder}
          inputMode="numeric"
          autoComplete="off"
          {...fieldProps(form, "maxQuantityPerOrder")}
        />
        <Input
          label={content.weightGrams}
          inputMode="numeric"
          autoComplete="off"
          {...fieldProps(form, "weightGrams")}
        />
        <Select label={content.parcelSize} {...fieldProps(form, "parcelSize")}>
          {Object.values(ParcelSize).map((size) => (
            <option key={size} value={size}>
              {parcelSizeLabels[size]}
            </option>
          ))}
        </Select>
      </div>
    </SectionCard>
  );
}
