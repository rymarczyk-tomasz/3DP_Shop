import type { ReactNode } from "react";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { adminFormContent } from "@/content/pl/admin-form";
import { fieldProps } from "@/lib/form-field";
import { formPart, type FormWith } from "./form-part";

const { seo: content } = adminFormContent;

type SeoPart = { seoTitle: string; seoDescription: string };

type SeoSectionProps<Whole extends SeoPart, Output> = {
  form: FormWith<Whole, Output>;
  // What the page uses while a field is empty.
  texts: { emptyTitle: string; emptyDescription: string };
  children?: ReactNode;
};

export function SeoSection<Whole extends SeoPart, Output>({
  form: whole,
  texts,
  children,
}: SeoSectionProps<Whole, Output>) {
  const form = formPart<SeoPart>()(whole);
  return (
    <SectionCard title={content.title}>
      <Input
        label={content.seoTitle}
        hint={content.seoTitleHint(texts.emptyTitle)}
        {...fieldProps(form, "seoTitle")}
      />
      <Textarea
        label={content.seoDescription}
        hint={content.seoDescriptionHint(texts.emptyDescription)}
        className="min-h-24"
        {...fieldProps(form, "seoDescription")}
      />
      {children}
    </SectionCard>
  );
}
