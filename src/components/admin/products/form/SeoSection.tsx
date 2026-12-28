import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { productFormContent } from "@/content/pl/product-form";
import { fieldProps } from "@/lib/form-field";
import type { FormSectionProps } from "./product-form-type";

const { seo: content } = productFormContent;

export function SeoSection({ form }: FormSectionProps) {
  return (
    <SectionCard title={content.title}>
      <Input
        label={content.seoTitle}
        hint={content.seoTitleHint}
        {...fieldProps(form, "seoTitle")}
      />
      <Textarea
        label={content.seoDescription}
        hint={content.seoDescriptionHint}
        className="min-h-24"
        {...fieldProps(form, "seoDescription")}
      />
      <Checkbox label={content.googleFeedExcluded} {...form.register("googleFeedExcluded")} />
    </SectionCard>
  );
}
