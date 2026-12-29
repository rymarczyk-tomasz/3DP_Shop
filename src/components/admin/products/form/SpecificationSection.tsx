import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { productFormContent } from "@/content/pl/product-form";
import { fieldProps } from "@/lib/form-field";
import type { FormSectionProps } from "./product-form-type";

const { specification: content } = productFormContent;

export function SpecificationSection({ form }: FormSectionProps) {
  return (
    <SectionCard title={content.title}>
      <Input
        label={content.fitsText}
        placeholder={content.fitsPlaceholder}
        {...fieldProps(form, "fitsText")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={content.material} {...fieldProps(form, "material")} />
        <Input label={content.color} {...fieldProps(form, "color")} />
        <Input label={content.mounting} {...fieldProps(form, "mounting")} />
        <Input label={content.dimensions} {...fieldProps(form, "dimensions")} />
      </div>
    </SectionCard>
  );
}
