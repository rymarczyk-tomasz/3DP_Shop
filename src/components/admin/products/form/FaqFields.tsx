import { Plus } from "lucide-react";
import { useRef } from "react";
import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { productFormContent } from "@/content/pl/product-form";
import { fieldProps } from "@/lib/form-field";
import { maxFaqs } from "@/lib/validation/product-form";
import { focusLater } from "./focus-later";
import { OrderButtons } from "./OrderButtons";
import type { FormSectionProps } from "./product-form-type";

const { faq: content } = productFormContent;

export function FaqFields({ form }: FormSectionProps) {
  const { fields, append, move, remove } = useFieldArray({ control: form.control, name: "faqs" });
  const addButton = useRef<HTMLButtonElement>(null);
  return (
    <SectionCard title={content.title}>
      {fields.length === 0 && <p className="text-muted">{content.empty}</p>}
      {fields.map((field, index) => (
        <fieldset key={field.id} className="flex flex-col gap-3 border-b border-border pb-4">
          <legend className="sr-only">{content.item(index + 1)}</legend>
          <div className="flex items-center justify-between gap-3">
            <span aria-hidden className="text-sm text-muted">
              {content.item(index + 1)}
            </span>
            <OrderButtons
              labels={content}
              index={index}
              count={fields.length}
              onMove={(to) => move(index, to)}
              onRemove={() => {
                remove(index);
                focusLater(addButton);
              }}
            />
          </div>
          <Input label={content.question} {...fieldProps(form, `faqs.${index}.question`)} />
          <Textarea label={content.answer} {...fieldProps(form, `faqs.${index}.answer`)} />
        </fieldset>
      ))}
      <Button
        ref={addButton}
        variant="secondary"
        size="sm"
        disabled={fields.length >= maxFaqs}
        onClick={() => append({ question: "", answer: "" })}
      >
        <Plus aria-hidden className="size-4" />
        {content.add}
      </Button>
    </SectionCard>
  );
}
