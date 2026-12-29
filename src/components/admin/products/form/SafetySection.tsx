import { useWatch } from "react-hook-form";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { TextLink } from "@/components/ui/TextLink";
import { adminPaths } from "@/content/pl/admin";
import { productFormContent } from "@/content/pl/product-form";
import { fieldProps } from "@/lib/form-field";
import type { FormSectionProps } from "./product-form-type";

const { safety: content } = productFormContent;

type SafetySectionProps = FormSectionProps & { producerMissing: boolean };

// The GPSR texts of one product. What is missing is said here and never on the product page.
export function SafetySection({ form, producerMissing }: SafetySectionProps) {
  const texts = useWatch({ control: form.control, name: ["safetyWarnings", "safetyInfo"] });
  const textsMissing = texts.every((text) => text.trim() === "");
  return (
    <SectionCard title={content.title}>
      <p className="text-sm text-muted">{content.intro}</p>
      {producerMissing && (
        <div className="space-y-1">
          <FormAlert tone="error" role="status">
            {content.producerMissing}
          </FormAlert>
          <TextLink href={adminPaths.settings}>{content.producerLink}</TextLink>
        </div>
      )}
      {textsMissing && <FormAlert tone="info">{content.textsMissing}</FormAlert>}
      <Textarea
        label={content.warnings}
        hint={content.warningsHint}
        {...fieldProps(form, "safetyWarnings")}
      />
      <Textarea label={content.info} {...fieldProps(form, "safetyInfo")} />
    </SectionCard>
  );
}
