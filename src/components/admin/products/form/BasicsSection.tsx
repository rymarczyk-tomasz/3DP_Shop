import { RichTextField } from "@/components/admin/form/RichTextField";
import { SlugField } from "@/components/admin/form/SlugField";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { productFormContent } from "@/content/pl/product-form";
import { productPath } from "@/lib/catalog/navigation";
import { fieldProps } from "@/lib/form-field";
import type { FormSectionProps } from "./product-form-type";

const { basics: content } = productFormContent;

export function BasicsSection({ form, published }: FormSectionProps & { published: boolean }) {
  return (
    <SectionCard title={content.title}>
      <Input label={content.name} autoComplete="off" {...fieldProps(form, "name")} />
      <SlugField form={form} pathOf={productPath} published={published} />
      <RichTextField form={form} name="description" label={content.description} />
    </SectionCard>
  );
}
